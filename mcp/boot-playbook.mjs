import { lstatSync, readFileSync } from 'node:fs'
import { basename, join, resolve, sep } from 'node:path'
import { isCheckout } from './inspectors.mjs'
import { defaultVisualRoute, pcVisualGatesFor } from './recipes.mjs'

// This is an isolated local profile. Pin the listeners instead of inferring
// addresses from application configuration, script bodies or environment files.
export const defaultPorts = Object.freeze({ postgres: 5432, redis: 6379, boot: 8080, pc: 3006, app: 5173 })
const images = { postgres: 'postgres:16-alpine', redis: 'redis:7-alpine' }
const host = '127.0.0.1'
const url = port => 'http://' + host + ':' + port
const stat = path => lstatSync(path, { throwIfNoEntry: false })
const file = (dir, name) => stat(join(dir, name))?.isFile()
const task = (id, cwd, command, extra = {}) => ({ id, cwd, command, ...extra })
const probe = (cwd, command, timeoutSeconds = 90) => ({ cwd, command, intervalSeconds: 2, timeoutSeconds })

// lstat each directory too. A linked scripts folder must not opt a checkout in.
function localScript(dir, path) {
  const parts = path.split('/')
  const name = parts.pop()
  for (const part of parts) {
    dir = join(dir, part)
    if (!stat(dir)?.isDirectory()) return false
  }
  return file(dir, name)
}

function preflight(root, boot, ports) {
  const probeCommand = 'node -e \'for (const port of [' + Object.values(ports).join(',') +
    ']) { const s=require("node:net").createServer(); s.listen(port,"' + host + '",()=>s.close()) }\''
  const status = 'scripts/ai-stack-status.sh'
  if (!boot || !localScript(boot, status)) return [task('preflight', root, probeCommand)]
  const checks = [task('preflight', boot, 'bash ' + status + ' --json', {
    expect: 'Parse the JSON and stop on a conflict with any planned host port.'
  })]
  // A checkout's status script may only know the standard ports.
  if (Object.keys(ports).some(key => ports[key] !== defaultPorts[key])) {
    checks.push(task('custom-ports', root, probeCommand))
  }
  return checks
}

function client(dir, names, blockers) {
  let scripts
  const hasPackage = file(dir, 'package.json')
  if (hasPackage) {
    try {
      scripts = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))?.scripts
    } catch {
      blockers.push(basename(dir) + ' needs a readable, valid package.json')
    }
  }
  const has = name => typeof scripts?.[name] === 'string' && scripts[name].trim().length > 0
  const script = names.find(has)
  const vapor = !script && basename(dir) === 'mugsun-app' &&
    (has('verify:native') || (file(dir, 'pages.json') && file(dir, 'manifest.json')))
  if (!script && !vapor) {
    const fallback = basename(dir) === 'mugsun-app' ? ', verify:native or both pages.json and manifest.json' : ''
    blockers.push(basename(dir) + ' requires ' + names.join(' or ') + fallback)
  }
  const frozen = file(dir, 'pnpm-lock.yaml')
  const npm = !frozen && file(dir, 'package-lock.json')
  const runner = npm ? 'npm' : 'pnpm'
  return {
    install: hasPackage && (npm ? 'npm ci' : 'pnpm install' + (frozen ? ' --frozen-lockfile' : '')),
    vapor,
    dev: script && runner + ' run ' + script + (npm ? ' --' : ''),
    smoke: has('test:smoke') && runner + ' run test:smoke',
    has,
    npm
  }
}

// Only fixed commands and whitelisted script names enter shell strings.
// The caller supplies cwd separately, even for paths containing shell syntax.
function httpCheck(endpoint, predicate, optional = false) {
  return 'node --input-type=module -e \'try { const r = await fetch("' + endpoint +
    '", {redirect:"error",signal:AbortSignal.timeout(5000)}); ' +
    (optional ? 'if ([401,403,404].includes(r.status)) process.exit(77); ' : '') +
    'if (r.status !== 200 || !(' +
    predicate + ')) process.exit(1) } catch { process.exit(1) }\''
}

function web(id, cwd, client, port) {
  const command = client.vapor
    ? 'test -f unpackage/dist/build/web/index.html && exec python3 -m http.server ' + port +
      ' --bind ' + host + ' --directory unpackage/dist/build/web'
    : client.dev + ' --host ' + host + ' --port ' + port + (id === 'pc' ? ' --strictPort' : '')
  const endpoint = url(port) + '/'
  return task(id, cwd, command, {
    processGroup: id.toUpperCase() + '_PGID',
    health: { ...probe(cwd, httpCheck(endpoint, 'r.headers.get("content-type")?.includes("text/html")')), endpoint }
  })
}

function shutdown({ id, cwd, processGroup, captureStdout }) {
  // Never pass a missing, zero or reserved process group to kill.
  const command = processGroup
    ? 'node -e \'const id=Number(process.env.' + processGroup +
      '); if (!Number.isSafeInteger(id) || id <= 1) process.exit(1); process.kill(-id,"SIGINT")\''
    : 'docker stop --time 30 "${' + captureStdout + ':?missing container ID}"'
  return task(id, cwd, command, { requiresHandle: processGroup ?? captureStdout })
}

export function bootPlaybook(workspaceRoot = '.', overrides = {}, route = defaultVisualRoute) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) ||
    Object.entries(overrides).some(([key, value]) => !Object.hasOwn(defaultPorts, key) ||
      !Number.isInteger(value) || value < 1 || value > 65535)) throw new TypeError('Invalid host ports')
  const ports = { ...defaultPorts, ...overrides }
  if (new Set(Object.values(ports)).size !== Object.keys(ports).length) throw new TypeError('Host ports must be distinct')
  const visualGates = pcVisualGatesFor(route, ports.pc)
  const root = resolve(workspaceRoot)
  if (root.split(sep).some(part => /^(?:node_modules$|secrets$|\.env)/i.test(part))) {
    throw new TypeError('Expected a workspace or product checkout')
  }
  const missing = []
  const blockers = []
  const single = isCheckout(root)
  function checkout(name) {
    const dir = single && basename(root) === name ? root : join(root, name)
    if ((single && dir !== root) || !stat(dir)?.isDirectory()) {
      missing.push(name)
      blockers.push('Supply a workspace containing ' + name)
      return null
    }
    return dir
  }
  const boot = checkout('mugsun-boot')
  const pc = checkout('mugsun-pc')
  const app = checkout('mugsun-app')
  const buildable = boot && file(boot, 'pom.xml') && stat(join(boot, 'mugsun-boot-server'))?.isDirectory()
    && file(boot, 'mugsun-boot-server/pom.xml')
  if (boot && !buildable) {
    blockers.push('mugsun-boot needs pom.xml and mugsun-boot-server/pom.xml')
  }
  const desktop = pc ? client(pc, ['dev'], blockers) : {}
  const mobile = app ? client(app, ['dev:h5', 'dev'], blockers) : {}
  const prerequisites = [
    task('java', root, 'java -version 2>&1 | grep -E \'version "25[."]\''),
    task('jdk', root, 'javac -version 2>&1 | grep -E \'^javac 25([.]|$)\''),
    task('maven', root, 'mvn -version | grep -E \'Java version: 25([.,]|$)\''),
    task('node', root, 'node -e \'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22 || a===22 && b>=15 ? 0 : 1)\'',
      { requires: 'Node.js 22+ (22.15+ for the App CLI)' }),
    task('pnpm', pc ?? root, 'pnpm --version'),
    ...preflight(root, boot, ports),
    task('docker', root, 'docker info --format "{{.ServerVersion}}"'),
    ...Object.entries(images).map(([id, image]) => task(id + '-image', root,
      'docker image inspect ' + image + ' >/dev/null 2>&1 || docker pull ' + image))
  ]
  const nativeCheck = app && mobile.has('verify:native')
  if (desktop.npm || mobile.npm || nativeCheck) prerequisites.push(task('npm', root, 'npm --version'))
  if (mobile.vapor) {
    prerequisites.push(task('hbuilderx', app, 'command -v cli', { requires: 'HBuilderX CLI on PATH' }),
      task('python', app, 'python3 --version'))
  }

  const openapi = url(ports.boot) + '/v3/api-docs'
  const actuator = url(ports.boot) + '/actuator/health'
  const publish = id => 'docker run --rm --detach --publish ' + host + ':' + ports[id] + ':' + defaultPorts[id]
  const steps = [
    buildable && task('build-boot', boot, 'mvn -B -pl mugsun-boot-server -am install -DskipTests'),
    desktop.dev && task('install-pc', pc, desktop.install),
    (mobile.dev || mobile.vapor) && mobile.install && task('install-app', app, mobile.install),
    buildable && task('postgres', root, publish('postgres') +
      ' --env POSTGRES_DB=mugsun --env POSTGRES_USER=mugsun --env POSTGRES_PASSWORD ' + images.postgres, {
      captureStdout: 'POSTGRES_ID',
      health: probe(root, 'docker exec "$POSTGRES_ID" pg_isready -h 127.0.0.1 -U mugsun -d mugsun')
    }),
    buildable && task('redis', root, publish('redis') + ' ' + images.redis, {
      captureStdout: 'REDIS_ID',
      health: probe(root, 'docker exec "$REDIS_ID" redis-cli ping | grep -qx PONG')
    }),
    buildable && task('boot', boot, 'SPRING_DATASOURCE_USERNAME=mugsun SPRING_DATASOURCE_PASSWORD="$POSTGRES_PASSWORD" ' +
      'SPRING_DATASOURCE_URL=jdbc:postgresql://' + host + ':' + ports.postgres + '/mugsun ' +
      'SPRING_DATA_REDIS_HOST=' + host + ' SPRING_DATA_REDIS_PORT=' + ports.redis + ' SPRING_DATA_REDIS_PASSWORD="" ' +
      'mvn -B -pl mugsun-boot-server spring-boot:run ' +
      '"-Dspring-boot.run.arguments=--server.address=' + host + ' --server.port=' + ports.boot + '"', {
      processGroup: 'BOOT_PGID',
      health: { ...probe(boot, httpCheck(openapi, '(await r.json()).paths'), 180), endpoint: openapi }
    }),
    desktop.dev && web('pc', pc, desktop, ports.pc),
    mobile.vapor && task('app-publish', app, 'cli publish --platform h5 --project "$PWD"', {
      interactiveAlternative: 'cli launch web --project "$PWD"',
      expect: 'Wait for a successful HBuilderX Vapor Web build in unpackage/dist/build/web. Use launch web only for a separate IDE session.'
    }),
    (mobile.dev || mobile.vapor) && web('app', app, mobile, ports.app)
  ].filter(Boolean)
  const smokeChecks = buildable ? [
    task('openapi', boot, httpCheck(openapi, 'Object.keys((await r.json()).paths).length >= 100'), { endpoint: openapi }),
    task('actuator', boot, httpCheck(actuator, '(await r.json()).status === "UP"', true), {
      endpoint: actuator, skipExitCode: 77, skipReason: 'Actuator health is private or disabled (401, 403 or 404).'
    })
  ] : []
  const unavailableChecks = []
  const visualChecks = []
  const gate = pc && visualGates.find(g => desktop.has(g.script) && (!g.file || localScript(pc, g.file)))
  if (gate) visualChecks.push(task('pc-visual', pc, gate.command))
  else unavailableChecks.push('mugsun-pc has no available verify:visual or test:ui-check gate')
  if (nativeCheck) visualChecks.push(task('app-native', app, 'npm run verify:native'))
  else if (app) unavailableChecks.push('mugsun-app has no npm run verify:native script')
  if (desktop.smoke) smokeChecks.push(task('pc-smoke', pc, desktop.smoke))
  else unavailableChecks.push('mugsun-pc has no available test:smoke script')
  if (mobile.smoke) smokeChecks.push(task('app-smoke', app, mobile.smoke))
  else unavailableChecks.push('mugsun-app has no available test:smoke script')
  if (app && localScript(app, 'uni_modules/ms-ui/scripts/ms-ui-doctor.mjs')) {
    smokeChecks.push(task('app-doctor', app, 'node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict'))
  } else unavailableChecks.push('mugsun-app has no available ms-ui doctor')
  const stop = steps.filter(s => s.health).reverse().map(shutdown)

  return {
    workspaceRoot: root, ready: blockers.length === 0, missing, blockers, ports, route,
    execution: [
      'Read-only plan for trusted local checkouts and a local Docker daemon. If ready is false, run nothing.',
      'Use a clean POSIX shell with tracing off. Confirm clients target ' + url(ports.boot) + ' and smoke tests use disposable data.',
      'Run prerequisites then steps in order, setting cwd outside the command. Abort on failure or timeout.',
      'Before postgres, export POSTGRES_PASSWORD="$(node -p \'require("node:crypto").randomUUID()\')" in memory only. Never log it.',
      'Save captureStdout as a trimmed container ID. Start processGroup commands in isolated foreground groups, recording each positive PGID.',
      'Pass saved handles by environment. After each launch retry health until exit 0 within its deadline. Fail if the process exits.',
      'Run smokeChecks and the visualChecks for each changed client. Report unavailableChecks and skipExitCode results as skipped. Any other nonzero exit fails.',
      'In finally run stop in order for live handles owned by this run only, waiting for each exit. Unset POSTGRES_PASSWORD.',
      'Containers are disposable. Stopping them removes all local test data for this run.'
    ],
    prerequisites, steps, smokeChecks, visualChecks, unavailableChecks, stop
  }
}
