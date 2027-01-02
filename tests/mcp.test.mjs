import test from 'node:test'
import assert from 'node:assert/strict'
import childProcess, { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleRequest, TOOLS } from '../mcp/mugsun-mcp-server.mjs'
import { uxAuditPlaybook } from '../mcp/ux-audit-playbook.mjs'
import { RECIPES, getRecipe, listRecipes } from '../mcp/recipes.mjs'
import { inspectWorkspace, inspectBootContracts, inspectPcCatalog, inspectUiComponent } from '../mcp/inspectors.mjs'
import { scaffoldFeature } from '../mcp/scaffolder.mjs'
import { checkFile } from '../mcp/checker.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const server = 'mcp/mugsun-mcp-server.mjs'
const cli = 'scripts/mugsun-scaffold.mjs'
const main = 'mugsun-boot-core/src/main'
const spec = { name: 'purchase-order', title: '采购单管理', enTitle: 'Purchase Order' }
const read = path => readFileSync(path, 'utf8')

function sandbox(t) {
  const dir = mkdtempSync(join(root, '.mcp-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function put(dir, path, value, mode = 0o644) {
  const file = join(dir, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value), { mode })
  return file
}

function fixtures(t) {
  const workspaceRoot = sandbox(t)
  const bootDir = join(workspaceRoot, 'mugsun-boot')
  const pcDir = join(workspaceRoot, 'mugsun-pc')
  const mobileDir = join(workspaceRoot, 'mugsun-app')
  const uiDir = join(mobileDir, 'uni_modules/ms-ui')
  put(bootDir, 'pom.xml', '<project><parent><version>v1</version></parent><version>v2</version></project>')
  put(bootDir, main + '/resources/db/migration/V7__s1.sql', `
    -- INSERT INTO sys_menu VALUES (999);
    INSERT INTO sys_menu (name, id) VALUES ('s1, (1)', 101), ('s2', 102);
    INSERT INTO "sys_menu" VALUES (201, 's1');
    INSERT INTO other_table VALUES (999);
  `)
  put(bootDir, main + '/java/db/migration/V12__s1.java', '')
  put(bootDir, 'mugsun-boot-track/src/main/resources/db/track/migration/T5__s1.sql', '')
  put(bootDir, main + '/java/com/mugsun/boot/tenant/TenantPackageModules.java', `
    // GATED.put("/skip", Set.of("s1"));
    GATED.put("/s1", Set.of("s1",
      "s2"));
    GATED.put("/s2", Set.of("s2"));
  `)
  put(bootDir, main + '/resources/i18n/mugsun-boot_en.properties', '# s1\n! s2\ns1.a=v1\ns1.b: v1\ns2 v1\n')
  put(pcDir, 'package.json', { version: 'v1', scripts: { 'gen:api': 'v1', lint: 'v1' } })
  put(pcDir, 'src/assets/icons/offline-icons.json', [{ prefix: 'ri', icons: { 'add-line': {}, 'edit-line': {} } }])
  put(pcDir, 'scripts/offline-icons.extra.txt', 'ri:delete-bin-line\n# ri:skip\nri:add-line\n')
  put(pcDir, 'src/assets/styles/core/s1.scss', '.s1 { --art-bg: var(--el-bg-color); } /* --el-skip */')
  put(pcDir, 'src/api/s1.ts', '')
  put(pcDir, 'src/api/s2/index.ts', '')
  put(pcDir, 'src/locales/langs/zh.json', { pages: { biz: { s1: 'v1' } }, s1: 'v1' })
  put(pcDir, 'src/locales/langs/en.json', { pages: { biz: { s2: 'v1' } } })
  put(uiDir, 'llms-index.json', { components: [{ name: 'ms-list-page' }, { name: 'ms-list' }] })
  const attributes = Array.from({ length: 90 }, (_, i) => ({ name: 's' + i, type: 'string' }))
  put(uiDir, 'web-types.json', { contributions: { html: { elements: [
    { name: 'ms-list-page', attributes, js: { events: attributes }, slots: ['footer'] }
  ] } } })
  put(uiDir, 'registry.json', { items: [
    { name: 'ms-list-page', module: 'ms-ui-list', registryDependencies: ['ms-list'],
      files: [{ path: 'components/ms-row/ms-row.uvue' }], events: ['change'], props: ['v1'],
      expose: ['reload'], mpUsingComponents: { 'ms-empty': 's1' } },
    { name: 'ms-list', registryDependencies: ['ms-row', 'ms-list-page', 'ms-item'] }
  ] })
  return { workspaceRoot, bootDir, pcDir, mobileDir }
}

function node(args, input) {
  const result = spawnSync(process.execPath, args, { cwd: root, input, encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024 })
  assert.equal(result.error, undefined)
  assert.equal(result.status, 0, result.stderr.slice(0, 300))
  assert.equal(result.stderr, '')
  return result.stdout.trim()
}
const request = (method, params = {}, id = 1) => ({ jsonrpc: '2.0', id, method, params })
const call = (name, args = {}) => request('tools/call', { name: 'mugsun_' + name, arguments: args })
function rpc(...messages) {
  const input = messages.map(m => JSON.stringify(m)).join('\n') + '\n'
  return node([server], input).split('\n').map(line => {
    const response = JSON.parse(line)
    assert.equal(response.jsonrpc, '2.0')
    return response
  })
}
function data(response) {
  assert.equal(response.error, undefined)
  assert.equal(response.result.content[0].type, 'text')
  return JSON.parse(response.result.content[0].text)
}

test('MCP handshake, notifications, schemas, registration and JSON-RPC errors', () => {
  const config = JSON.parse(read(join(root, '.mcp.json')))
  assert.deepEqual(config.mcpServers.mugsun, { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/' + server] })
  const responses = rpc(request('initialize', { protocolVersion: '2024-11-05' }, 0),
    { jsonrpc: '2.0', method: 'notifications/initialized' }, request('ping'), request('tools/list'),
    request('missing'), call('missing'), call('scaffold_feature', { name: 's1', apply: 'true' }),
    call('check_file', { filePath: join(root, 'missing.java') }))
  assert.equal(responses.length, 7)
  const [init, ping, list, method, tool, args, missing] = responses
  assert.equal(init.id, 0)
  assert.equal(init.result.protocolVersion, '2024-11-05')
  assert.deepEqual(init.result.serverInfo, { name: 'mugsun-mcp', version: '3.0.0' })
  assert.match(init.result.instructions, /mugsun-autopilot.*mugsun_boot_playbook.*mugsun_ux_audit_playbook/)
  assert.deepEqual(ping.result, {})
  assert.deepEqual(list.result.tools, TOOLS)
  assert.equal(TOOLS.length, 10)
  assert.equal(new Set(TOOLS.map(t => t.name)).size, 10)
  for (const { name, inputSchema, description } of TOOLS) {
    assert.match(name, /^mugsun_/)
    assert.ok(description)
    assert.equal(inputSchema.type, 'object')
    assert.equal(inputSchema.additionalProperties, false)
    for (const key of inputSchema.required) assert.ok(inputSchema.properties[key])
    assert.equal(handleRequest(request('tools/call', { name, arguments: { unexpected: true } })).error.code, -32602)
  }
  assert.deepEqual([method, tool, args, missing].map(r => r.error.code), [-32601, -32602, -32602, -32603])
  assert.equal(handleRequest(null).error.code, -32600)
  assert.equal(handleRequest(call('get_recipe', { id: 'missing' })).error.code, -32602)
  assert.equal(handleRequest(call('scaffold_feature', { name: 's1', fields: [{ type: 'text' }] })).error.code, -32602)
  assert.equal(JSON.parse(node([server], '{\n')).error.code, -32700)
})

test('byte-counted frames handle split Unicode, notifications and mixed line traffic', { timeout: 10000 }, async t => {
  const proc = spawn(process.execPath, [server], { cwd: root })
  t.after(() => { if (proc.exitCode === null) proc.kill() })
  const finish = once(proc, 'close')
  const chunks = []
  proc.stdout.on('data', chunk => chunks.push(chunk))
  function frame(value) {
    const data = JSON.stringify(value)
    return Buffer.from('Content-Length: ' + Buffer.byteLength(data) + '\r\nContent-Type: application/json\r\n\r\n' + data)
  }
  const bytes = Buffer.concat([frame({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    frame(call('scaffold_feature', { ...spec, targets: ['mobile'] })),
    Buffer.from(JSON.stringify(request('ping', {}, 's1')) + '\n'), frame(request('ping', {}, 2))])
  const split = bytes.indexOf('采') + 1
  proc.stdin.write(bytes.subarray(0, 4))
  proc.stdin.write(bytes.subarray(4, split))
  proc.stdin.end(bytes.subarray(split))
  const [status] = await finish
  assert.equal(status, 0)
  let output = Buffer.concat(chunks)
  function next() {
    const end = output.indexOf('\r\n\r\n')
    assert.ok(end > 0)
    const size = Number(output.subarray(0, end).toString().match(/^Content-Length: (\d+)$/)[1])
    const body = output.subarray(end + 4, end + 4 + size)
    output = output.subarray(end + 4 + size)
    return JSON.parse(body)
  }
  assert.equal(data(next()).i18nPatch.zh.pages.biz.purchaseOrder.label, spec.title)
  const lf = output.indexOf(10)
  assert.equal(JSON.parse(output.subarray(0, lf)).id, 's1')
  output = output.subarray(lf + 1)
  assert.equal(next().id, 2)
  assert.equal(output.length, 0)
})

test('all eight recipes provide complete integration and theme constraints', () => {
  assert.equal(RECIPES.length, 8)
  for (const summary of listRecipes()) {
    const r = getRecipe(summary.id)
    assert.ok(r.title && r.enTitle && r.summary && r.stack.length && r.guardrails.length && r.layoutAnatomy.length)
    assert.ok(Object.keys(r.fileMap).length)
    assert.deepEqual(Object.keys(r.states), ['loading', 'empty', 'error', 'dark', 'mobile390'])
    const { uiCraft, visualVerify } = r
    assert.deepEqual(Object.keys(uiCraft.states), ['default', 'loading', 'empty', 'error', 'darkNarrow'])
    const nonempty = value => typeof value === 'string' && value.trim().length > 0
    assert.ok([uiCraft.target, uiCraft.hierarchy, uiCraft.interaction, uiCraft.theme,
      ...Object.values(uiCraft.states), visualVerify.appliesTo].every(nonempty))
    assert.match(uiCraft.states.darkNarrow, /390px.*354px/)
    assert.ok(uiCraft.layoutBlocks.length && uiCraft.layoutBlocks.every(nonempty))
    assert.deepEqual(uiCraft.tokens, r.designTokenConstraints.tokens)
    assert.ok(uiCraft.tokens.length >= 3 && uiCraft.tokens.every(t => /^var\(--(?:el|art|ms)-[\w-]+\)$/.test(t)))
    assert.ok(visualVerify.loop.length >= 4 && visualVerify.loop.every(nonempty))
    assert.ok(visualVerify.commands.length && visualVerify.commands.every(c =>
      c.cwd === (r.fileMap.mobile ? 'mugsun-app' : 'mugsun-pc') && nonempty(c.command)))
    assert.deepEqual(visualVerify.widths, [390, 354])
    if (r.fileMap.mobile) {
      for (const block of ['app-hero-card', 'app-metric-strip', 'app-filter-bar', 'app-section-card']) {
        assert.ok(uiCraft.layoutBlocks.includes(block))
      }
      assert.ok(visualVerify.commands.some(c => c.command === 'node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict'))
    } else {
      const primary = visualVerify.commands.find(c => c.script === 'verify:visual')
      assert.equal(primary.command, 'pnpm run verify:visual --route /system/purchase-order --base-url http://127.0.0.1:3006 --login')
      assert.match(primary.when, /scripts\/ai-visual-verify\.mjs/)
      assert.ok(visualVerify.commands.some(c => c.cwd === 'mugsun-pc' && c.command === 'pnpm run test:ui-check'))
    }
    assert.deepEqual(Object.keys(r.permissionCodes.actions), ['create', 'edit', 'delete', 'query', 'export', 'submit'])
    assert.match(JSON.stringify(r.designTokenConstraints), /var\(--(?:el|ms|art)-/)
    assert.doesNotMatch(JSON.stringify(r), /#[a-f0-9]{3,8}\b/i)
  }
})

test('all ten tools work over real newline stdio with live repository fixtures', t => {
  const { workspaceRoot, bootDir, pcDir, mobileDir } = fixtures(t)
  const [workspace, list, recipe, boot, pc, ui, preview, checked, playbook, audit] = rpc(
    call('inspect_workspace', { workspaceRoot }), call('list_recipes'), call('get_recipe', { id: 'crud-standard' }),
    call('inspect_boot_contracts', { bootDir, query: 's1', limit: 1 }), call('inspect_pc_catalog', { pcDir, iconQuery: 'add' }),
    call('inspect_ui_component', { uiDir: mobileDir, query: 'ms-list-page', limit: 1 }),
    call('scaffold_feature', { ...spec, bootDir }), call('check_file', { filePath: join(pcDir, 'src/api/s1.ts') }),
    call('boot_playbook', { workspaceRoot }), call('ux_audit_playbook', { workspaceRoot })
  ).map(data)
  assert.equal(audit.workspaceRoot, workspaceRoot)
  assert.deepEqual(audit.commands.map(c => c.cwd), [pcDir, mobileDir])
  assert.equal(playbook.ready, false)
  assert.ok(playbook.blockers.length)
  assert.equal(workspace.repos.length, 3)
  assert.equal(workspace.repos.find(r => r.name === 'mugsun-boot').version, 'v2')
  assert.deepEqual(workspace.repos.find(r => r.name === 'mugsun-pc').generators, ['pnpm run gen:api'])
  assert.equal(list.length, 8)
  assert.equal(recipe.id, 'crud-standard')
  assert.deepEqual(boot.flyway, { maxV: 12, maxT: 5, nextVersion: 13, nextTrackVersion: 6 })
  assert.deepEqual(boot.tenantPackageModules, { '/s1': ['s1', 's2'], '/s2': ['s2'] })
  assert.equal(boot.sysMenu.minId, 101)
  assert.equal(boot.sysMenu.maxId, 201)
  assert.equal(boot.sysMenu.suggestedNextId, 202)
  assert.deepEqual(boot.sysMenu.ranges, [{ start: 101, end: 102 }])
  assert.deepEqual(boot.i18n, { total: 3, matched: 2, keys: ['s1.a'] })
  assert.deepEqual(pc.icons, { total: 3, matched: 1, items: ['ri:add-line'] })
  assert.deepEqual(pc.tokens.el.items, ['--el-bg-color'])
  assert.deepEqual(pc.tokens.art.items, ['--art-bg'])
  assert.deepEqual(pc.apiModules, ['s1.ts', 's2'])
  assert.ok(pc.warnings.length)
  assert.equal(ui.module, 'ms-ui-list')
  assert.equal(ui.attributes.length, 90)
  assert.equal(ui.props.length, 91)
  assert.equal(ui.events.length, 91)
  assert.deepEqual(ui.slots, ['footer'])
  assert.deepEqual(ui.expose, ['reload'])
  assert.deepEqual(ui.mpUsingComponents.sort(), ['ms-empty', 'ms-item', 'ms-list', 'ms-row'])
  assert.equal(preview.migrationVersion, 13)
  assert.ok(preview.dryRun && checked.ok)
})

const auditPlan = args => data(handleRequest(call('ux_audit_playbook', args)))

test('UX audit covers both journeys, every screen, both themes and locales without running verifiers', t => {
  const workspaceRoot = join(sandbox(t), 'two words')
  const marker = join(workspaceRoot, 'ran')
  for (const [name, script] of [['pc', 'verify:visual'], ['app', 'verify:native']]) {
    put(workspaceRoot, 'mugsun-' + name + '/package.json', { scripts: { [script]: 'touch ../ran' } })
  }
  const plan = auditPlan({ workspaceRoot })
  assert.deepEqual(auditPlan({ workspaceRoot, target: 'all' }), plan)
  assert.equal(existsSync(marker), false)
  assert.equal(plan.target, 'all')
  assert.deepEqual(plan.routes, { pc: ['/system/purchase-order'], app: ['/pages/purchase-order/index'] })
  assert.deepEqual(plan.commands.map(c => c.command), ['pnpm run verify:visual', 'npm run verify:native'])
  assert.deepEqual(plan.commands[0].args, ['--route', '/system/purchase-order', '--base-url', 'http://127.0.0.1:3006',
    '--login', '--out', 'test-results/visual/system-purchase-order', '--interactive'])
  assert.deepEqual(plan.commands[1].args, [])
  for (const { command, args, commandLine } of plan.commands) assert.equal(commandLine, [command, ...args].join(' '))
  const expected = []
  for (const [target, width, height] of [['pc', 1440, 900], ['app', 390, 844], ['app', 354, 760]]) {
    for (const theme of ['light', 'dark']) {
      for (const locale of ['zh', 'en']) expected.push({ target, width, height, theme, locale })
    }
  }
  assert.deepEqual(plan.captureMatrix, expected)
  for (const state of ['default', 'loading', 'empty', 'error', 'offline', 'invalid', 'saved']) {
    assert.ok(plan.states.includes(state))
  }
  for (const target of ['pc', 'app']) {
    const journey = plan.realUserWalkthrough[target]
    const actions = journey.map(s => s.action)
    assert.ok(journey.every(s => s.instruction && s.expect))
    assert.deepEqual(actions, ['open', 'tabs', 'search', 'filter', 'empty-submit', 'invalid-submit',
      'offline', 'retry', 'save', 'theme', 'locale', 'brand', 'scroll-bottom', 'back', 'friction'])
    assert.match(journey.find(s => s.action === 'offline').instruction, /valid draft.*disconnect/i)
    assert.match(journey.find(s => s.action === 'save').instruction, /pending or committed/)
  }
  assert.match(JSON.stringify(plan.realUserWalkthrough.pc), /keyboard/i)
  assert.match(JSON.stringify(plan.realUserWalkthrough.app), /simulator/i)
  assert.match(plan.execution.join(' '), /every PNG/i)
})

test('UX thresholds, copy detection and the twelve native checks are actionable', () => {
  const { pixelGeometryThresholds, nativeFeelRubric } = auditPlan()
  const { rawCopyLeakPatterns, ...limits } = pixelGeometryThresholds
  assert.deepEqual(limits, {
    horizontalOverflow: 0, minTapTargetPx: { mobile: 44, desktop: 36 },
    minContrastBody: 4.5, minContrastLarge: 3, maxDarkWhiteLeaks: 0,
    maxClippedText: 0, maxBrokenImages: 0, maxConsoleErrors: 0
  })
  const patterns = rawCopyLeakPatterns.map(source => new RegExp(source, 'u'))
  const leaks = text => patterns.some(re => re.test(text))
  for (const text of ['undefined', 'null', '[object Object]', 'ReferenceError: v1',
    'pages.orders.title', 'i18n.s1', 'orderId', 'TODO', '{{name}}', 'Network Error',
    'Request failed with status code 500']) assert.ok(leaks(text), text)
  for (const text of ['采购单审批', 'Order details', 'Save changes', 'Annulled']) assert.ok(!leaks(text), text)
  assert.equal(nativeFeelRubric.length, 12)
  assert.equal(new Set(nativeFeelRubric.map(rule => rule.id)).size, 12)
  assert.ok(nativeFeelRubric.every(rule => rule.check.length > 30))
  const checks = nativeFeelRubric.map(rule => rule.check).join(' ').toLowerCase()
  for (const term of ['safe-area', '44pt', 'press-scale', 'haptic', 'squircle', 'elevation', '354px',
    'orphan', 'tap-highlight', 'user-select', 'scrollbar', 'overscroll', 'english', 'vapor', 'apple hig']) {
    assert.ok(checks.includes(term), term)
  }
})

test('UX audit scopes overrides and never selects a sibling, parent or linked checkout', t => {
  const { workspaceRoot, pcDir, mobileDir } = fixtures(t)
  const routes = ['/orders/list', '/orders/edit']
  const viewports = [{ width: 768, height: 1024 }]
  const plan = auditPlan({ workspaceRoot: pcDir, target: 'pc', routes, viewports })
  assert.deepEqual(plan.routes, { pc: routes })
  assert.deepEqual(Object.keys(plan.realUserWalkthrough), ['pc'])
  assert.equal(plan.captureMatrix.length, 4)
  assert.ok(plan.captureMatrix.every(c => c.target === 'pc' && c.width === 768 && c.height === 1024))
  assert.deepEqual(plan.commands.map(c => c.args[1]), routes)
  assert.ok(plan.commands.every(c => c.cwd === pcDir && c.command === 'pnpm run verify:visual'))
  const app = auditPlan({ workspaceRoot, target: 'app', routes })
  assert.deepEqual(app.routes, { app: routes })
  assert.deepEqual(Object.keys(app.realUserWalkthrough), ['app'])
  assert.equal(app.captureMatrix.length, 8)
  assert.deepEqual(app.commands.map(c => c.cwd), [mobileDir])
  const other = sandbox(t)
  symlinkSync(mobileDir, join(other, 'mugsun-app'), 'dir')
  const link = join(other, 'workspace')
  symlinkSync(workspaceRoot, link, 'dir')
  assert.throws(() => uxAuditPlaybook({ workspaceRoot: link }), TypeError)
  assert.equal(handleRequest(call('ux_audit_playbook', { workspaceRoot: link })).error.code, -32602)
  for (const root of [pcDir, other]) {
    const blocked = auditPlan({ workspaceRoot: root, target: 'app' })
    assert.equal(blocked.commands[0].cwd, null)
    assert.ok(blocked.blockers.length)
    assert.ok(!JSON.stringify(blocked).includes(mobileDir))
  }
})

test('annotating an audit leaves its inputs and future thresholds and checks unchanged', () => {
  const routes = ['/s1']
  const plan = uxAuditPlaybook({ routes })
  const baseline = uxAuditPlaybook({ routes })
  plan.routes.pc.push('/s2')
  plan.pixelGeometryThresholds.minTapTargetPx.mobile = 1
  plan.nativeFeelRubric[0].check = 's1'
  plan.execution.pop()
  assert.deepEqual(routes, ['/s1'])
  assert.deepEqual(plan.routes.app, routes)
  assert.deepEqual(uxAuditPlaybook({ routes }), baseline)
})

test('PC audit isolates colliding output paths and only treats /auth/ as public', () => {
  const routes = ['/auth/', '/auth/login', '/auth', '/authz/login', '/', '/root', '/s1/s2', '/s1-s2',
    '/S1.S2', '/s1_s2/', '/s1--s2', '/s1-s2-2', '/s1/' + 'a'.repeat(300)]
  const outputs = list => auditPlan({ target: 'pc', routes: list }).commands.map(({ args }, i) => {
    assert.equal(args.filter(a => a === '--login').length, list[i].startsWith('/auth/') ? 0 : 1)
    assert.equal(args.filter(a => a === '--out').length, 1)
    const out = args[args.indexOf('--out') + 1]
    assert.match(out, /^test-results\/visual\/[a-z0-9][a-z0-9-]{0,127}$/)
    return out
  })
  const paths = outputs(routes)
  assert.equal(new Set(paths).size, routes.length)
  assert.deepEqual(outputs(routes.toReversed()).reverse(), paths)
})

test('interactive audit passes each literal PC route once and keeps the App verifier separate', t => {
  const { workspaceRoot, pcDir, mobileDir } = fixtures(t)
  const routes = ['/s1/list.v2', '/s2/item_1/']
  const plan = uxAuditPlaybook({ workspaceRoot, routes })
  assert.deepEqual(plan, auditPlan({ workspaceRoot, routes }))
  assert.equal(plan.commands.length, 3)
  for (const [index, route] of routes.entries()) {
    const { cwd, commandLine } = plan.commands[index]
    assert.equal(cwd, pcDir)
    const out = 'test-results/visual/' + ['s1-list-v2', 's2-item-1'][index]
    assert.equal(commandLine, 'pnpm run verify:visual --route ' + route +
      ' --base-url http://127.0.0.1:3006 --login --out ' + out + ' --interactive')
    const probe = spawnSync('sh', ['-c', 'pnpm() { printf "%s\\n" "$@"; }\n' + commandLine], { cwd, encoding: 'utf8' })
    assert.equal(probe.status, 0)
    assert.deepEqual(probe.stdout.trimEnd().split('\n'),
      ['run', 'verify:visual', '--route', route, '--base-url', 'http://127.0.0.1:3006',
        '--login', '--out', out, '--interactive'])
  }
  assert.equal(plan.commands[2].cwd, mobileDir)
  assert.equal(plan.commands[2].commandLine, 'npm run verify:native')
})

test('UX audit rejects malformed or ambiguous input through the module and MCP', () => {
  const viewport = { width: 390, height: 844 }
  const bad = [
    null, [], { extra: true }, { target: 'mobile' }, { target: 'constructor' }, { target: 'PC' },
    { target: null }, { workspaceRoot: ' ' }, { workspaceRoot: 's1\0s2' },
    { workspaceRoot: '../s1' }, { workspaceRoot: 's1/../s2' }, { workspaceRoot: 's1\\..\\s2' },
    { routes: [] }, { routes: '/s1' }, { routes: [['/s1']] }, { routes: ['/s1', '/s2/..'] },
    { routes: ['/s1', '/s1'] }, { viewports: [] }, { viewports: [viewport, { height: 844, width: 390 }] },
    { viewports: [{ width: 1 }] }, { viewports: [{ ...viewport, scale: 2 }] },
    ...[0, -1, 2.5, 16385, '390', null].map(width => ({ viewports: [{ ...viewport, width }] })),
    ...[null, 's1', '//s1', '/../s1', '/a/../b', '/./a', '/a\\b', '/a?x', '/a#x', '/%2e%2e/s1',
      '/a b', '/a\n', '/a;b', '/s1 --interactive'].map(path => ({ routes: [path] }))
  ]
  for (const args of bad) {
    assert.throws(() => uxAuditPlaybook(args), TypeError, JSON.stringify(args))
    assert.equal(handleRequest(call('ux_audit_playbook', args)).error?.code, -32602, JSON.stringify(args))
  }
})

test('boot plan is deterministic, read-only and gates launches on local readiness', t => {
  const workspaceRoot = join(sandbox(t), 'two words', 'mugsun-workspace')
  const boot = join(workspaceRoot, 'mugsun-boot')
  const pc = join(workspaceRoot, 'mugsun-pc')
  const app = join(workspaceRoot, 'mugsun-app')
  put(boot, 'pom.xml', '<project/>')
  put(boot, 'mugsun-boot-server/pom.xml', '<project/>')
  put(pc, 'package.json', { scripts: { dev: 's1', 'test:smoke': 's2' } })
  put(app, 'package.json', { scripts: { dev: 's3', 'dev:h5': 's4-private' } })
  const plan = () => data(handleRequest(call('boot_playbook', { workspaceRoot })))
  const run = plan()
  assert.deepEqual(plan(), run)
  assert.equal(run.ready, true)
  assert.deepEqual(run.blockers, [])
  assert.deepEqual(run.ports, { postgres: 5432, redis: 6379, boot: 8080, pc: 3006, app: 5173 })
  const services = run.steps.filter(s => s.health)
  assert.deepEqual(services.map(s => s.id), ['postgres', 'redis', 'boot', 'pc', 'app'])
  assert.deepEqual(services.map(s => s.cwd), [workspaceRoot, workspaceRoot, boot, pc, app])
  assert.deepEqual(run.stop.map(s => s.id), services.map(s => s.id).reverse())
  for (const item of [...run.prerequisites, ...run.steps, ...run.smokeChecks, ...run.stop]) {
    assert.ok(item.command && item.cwd && !item.command.includes(workspaceRoot))
    if (item.health) assert.ok(item.health.command && item.health.cwd && item.health.timeoutSeconds > 0)
  }
  assert.match(services[2].command, /mugsun-boot-server .*spring-boot:run/)
  assert.match(services[3].command, /--port 3006/)
  assert.match(services[4].command, /dev:h5 .*--port 5173/)
  assert.ok(run.smokeChecks.some(s => s.cwd === pc && s.command === 'pnpm run test:smoke'))
  assert.ok(run.unavailableChecks.some(s => s.includes('mugsun-app')))
  for (const item of [...run.prerequisites, ...run.steps, ...services.map(s => s.health), ...run.smokeChecks, ...run.stop]) {
    assert.equal(spawnSync('sh', ['-n', '-c', item.command]).status, 0, item.command)
  }
  assert.ok(!JSON.stringify(run).includes('s4-private'))
  assert.deepEqual(fs.readdirSync(app), ['package.json'])
  put(app, 'package.json', { scripts: { dev: 's3' } })
  assert.match(plan().steps.find(s => s.id === 'app').command, /run dev /)
  put(app, 'package-lock.json', {})
  put(app, 'uni_modules/ms-ui/scripts/ms-ui-doctor.mjs', '')
  assert.equal(plan().steps.find(s => s.id === 'install-app').command, 'npm ci')
  assert.match(plan().steps.find(s => s.id === 'app').command, /^npm run dev -- --host/)
  assert.ok(plan().smokeChecks.some(s => s.id === 'app-doctor'))
  const single = data(handleRequest(call('boot_playbook', { workspaceRoot: pc })))
  assert.equal(single.ready, false)
  assert.deepEqual(single.missing, ['mugsun-boot', 'mugsun-app'])
  assert.equal(handleRequest(call('boot_playbook', { apply: true })).error.code, -32602)
})

function bootFixture(t) {
  const workspaceRoot = sandbox(t)
  const boot = join(workspaceRoot, 'mugsun-boot')
  const pc = join(workspaceRoot, 'mugsun-pc')
  const app = join(workspaceRoot, 'mugsun-app')
  put(boot, 'pom.xml', '<project/>')
  put(boot, 'mugsun-boot-server/pom.xml', '<project/>')
  put(pc, 'package.json', { scripts: { dev: 's1', 'test:ui-check': 's2', 'verify:visual': 's3' } })
  put(app, 'package.json', { scripts: { 'dev:h5': 's4' } })
  const plan = (ports = {}, route) => data(handleRequest(call('boot_playbook', {
    workspaceRoot, ports, ...(route === undefined ? {} : { route })
  })))
  return { workspaceRoot, boot, pc, app, plan }
}

test('Vapor projects publish before a port-aware static preview and run the native check', t => {
  const { plan, app } = bootFixture(t)
  put(app, 'package.json', { scripts: { 'verify:native': 's1' } })
  const run = plan({ app: 15173 })
  assert.deepEqual(run.blockers, [])
  assert.equal(run.ready, true)
  assert.deepEqual(run.steps.slice(-2).map(s => s.id), ['app-publish', 'app'])
  const [publish, preview] = run.steps.slice(-2)
  assert.equal(publish.cwd, app)
  assert.match(publish.command, /^cli publish --platform h5 /)
  assert.match(publish.interactiveAlternative, /^cli launch web /)
  assert.match(preview.command, /http\.server 15173 --bind 127\.0\.0\.1 --directory unpackage\/dist\/build\/web/)
  assert.equal(preview.health.endpoint, 'http://127.0.0.1:15173/')
  assert.equal(preview.processGroup, 'APP_PGID')
  assert.equal(run.stop[0].requiresHandle, 'APP_PGID')
  assert.ok(!run.stop.some(s => s.id === publish.id))
  assert.ok(run.visualChecks.some(s => s.cwd === app && s.command === 'npm run verify:native'))
  for (const id of ['hbuilderx', 'python', 'npm']) assert.ok(run.prerequisites.some(s => s.id === id))
  for (const command of [publish.command, publish.interactiveAlternative, preview.command]) {
    assert.equal(spawnSync('sh', ['-n', '-c', command]).status, 0)
  }
  assert.deepEqual(fs.readdirSync(app), ['package.json'])
})

test('Vapor markers require two local files and never displace a custom dev script', t => {
  const { plan, app } = bootFixture(t)
  rmSync(join(app, 'package.json'))
  const pages = put(app, 'pages.json', {})
  assert.equal(plan().ready, false)
  symlinkSync(pages, join(app, 'manifest.json'))
  assert.equal(plan().ready, false)
  rmSync(join(app, 'manifest.json'))
  put(app, 'manifest.json', {})
  const run = plan()
  assert.equal(run.ready, true)
  assert.ok(run.steps.some(s => s.id === 'app-publish'))
  assert.ok(!run.steps.some(s => s.id === 'install-app'))
  assert.ok(run.unavailableChecks.some(s => s.includes('npm run verify:native')))
  for (const name of ['dev', 'dev:h5']) {
    put(app, 'package.json', { scripts: { [name]: 's1', 'verify:native': 's2' } })
    const custom = plan()
    assert.equal(custom.ready, true)
    assert.ok(custom.steps.at(-1).command.includes('run ' + name + ' --host'))
    assert.ok(!custom.steps.some(s => s.id === 'app-publish'))
    assert.ok(!custom.prerequisites.some(s => s.id === 'hbuilderx'))
  }
})

test('single checkouts and missing siblings contain only local, addressable actions', t => {
  const { boot, pc, app, workspaceRoot } = bootFixture(t)
  for (const dir of [boot, pc, app, join(workspaceRoot, 'absent')]) {
    const plan = data(handleRequest(call('boot_playbook', { workspaceRoot: dir })))
    assert.equal(plan.ready, false)
    assert.deepEqual(plan.missing, [boot, pc, app].filter(d => d !== dir).map(d => basename(d)))
    for (const action of [...plan.steps, ...plan.stop, ...plan.smokeChecks, ...plan.visualChecks]) {
      assert.equal(action.cwd, dir)
      assert.ok(action.command)
    }
    assert.deepEqual(plan.stop.map(s => s.id), dir === boot ? ['boot', 'redis', 'postgres']
      : dir === pc ? ['pc'] : dir === app ? ['app'] : [])
  }
  rmSync(app, { recursive: true })
  const partial = data(handleRequest(call('boot_playbook', { workspaceRoot })))
  assert.deepEqual(partial.missing, ['mugsun-app'])
  assert.ok(!partial.steps.some(s => s.id === 'app'))
})

test('preflight and visual verification discover local scripts without executing or following links', t => {
  const { plan, boot, pc } = bootFixture(t)
  const preflight = run => run.prerequisites.find(s => s.id === 'preflight')
  assert.match(preflight(plan()).command, /node:net/)
  assert.equal(plan().visualChecks[0].command, 'pnpm run test:ui-check')
  const status = put(boot, 'scripts/ai-stack-status.sh', 'exit 1')
  const visual = put(pc, 'scripts/ai-visual-verify.mjs', 'throw Error()')
  const run = plan()
  assert.equal(preflight(run).cwd, boot)
  assert.match(preflight(run).command, /scripts\/ai-stack-status\.sh --json$/)
  assert.equal(run.visualChecks[0].command, 'pnpm run verify:visual --route /system/purchase-order --base-url http://127.0.0.1:3006 --login')
  assert.equal(run.visualChecks[0].cwd, pc)
  const [audit] = auditPlan({ workspaceRoot: pc, target: 'pc', routes: [run.route] }).commands
  assert.equal(audit.commandLine, run.visualChecks[0].command + ' --out test-results/visual/system-purchase-order --interactive')
  assert.doesNotMatch(plan({}, '/auth/login').visualChecks[0].command, /--login/)
  assert.deepEqual(plan(), run)
  const custom = plan({ boot: 18080 })
  assert.match(preflight(custom).command, /ai-stack-status/)
  assert.ok(custom.prerequisites.some(s => s.command.includes('18080')))
  put(pc, 'package.json', { scripts: { dev: 's1', 'test:ui-check': 's2' } })
  assert.equal(plan().visualChecks[0].command, 'pnpm run test:ui-check')
  rmSync(status)
  symlinkSync(visual, status)
  assert.match(preflight(plan()).command, /node:net/)
  rmSync(join(boot, 'scripts'), { recursive: true })
  symlinkSync(join(pc, 'scripts'), join(boot, 'scripts'), 'dir')
  put(pc, 'scripts/ai-stack-status.sh', 'exit 1')
  assert.match(preflight(plan()).command, /node:net/)
})

test('visual command passes the requested route and PC listener as separate arguments', t => {
  const { plan, pc } = bootFixture(t)
  const ports = { pc: 13006, boot: 18080 }
  const route = '/system/s1-detail/item_2'
  assert.equal(plan(ports, route).visualChecks[0].command, 'pnpm run test:ui-check')
  put(pc, 'scripts/ai-visual-verify.mjs', '')
  const run = plan(ports, route)
  const [check] = run.visualChecks
  assert.equal(run.route, route)
  assert.equal(check.cwd, pc)
  assert.equal(check.command, 'pnpm run verify:visual --route /system/s1-detail/item_2 --base-url http://127.0.0.1:13006 --login')
  const result = spawnSync('sh', ['-c', 'pnpm() { printf "%s\\n" "$@"; }\n' + check.command], {
    cwd: check.cwd, encoding: 'utf8'
  })
  assert.equal(result.status, 0)
  assert.deepEqual(result.stdout.trim().split('\n'), [
    'run', 'verify:visual', '--route', route, '--base-url', 'http://127.0.0.1:13006', '--login'
  ])
  assert.equal(plan().route, '/system/purchase-order')
  assert.equal(plan({}, '/').visualChecks[0].command, 'pnpm run verify:visual --route / --base-url http://127.0.0.1:3006 --login')
})

test('invalid PC routes fail before discovery, including on a workspace without a verifier', t => {
  const workspaceRoot = sandbox(t)
  for (const route of [null, 1, [], {}, '', 's1', '//s1', '/a//b', '/./a', '/..', '/a/../b',
    '/%2e%2e/b', '/a%2fb', '/a\\b', '/a?b', '/a#b', '/a b', ' /a', '/a ', '/a\t', '/a\n',
    '/a\r', '/a\0', '/a\u007f', '/a\u00a0', '/a\u2028', '/a;b', '/a|b', '/a&b', '/$(s1)', "/a'b"]) {
    const reply = handleRequest(call('boot_playbook', { workspaceRoot, route }))
    assert.equal(reply.error?.code, -32602, JSON.stringify(route))
  }
})

test('port overrides are isolated, validated and preserve internal data service ports', t => {
  const { plan, workspaceRoot } = bootFixture(t)
  const ports = { postgres: 15432, redis: 16379, boot: 18080, pc: 13006, app: 15173 }
  const run = plan(ports)
  assert.equal(run.ready, true)
  assert.deepEqual(run.ports, ports)
  const service = id => run.steps.find(s => s.id === id)
  for (const [id, port] of Object.entries(ports)) {
    assert.ok(run.prerequisites.find(s => s.id === 'preflight').command.includes(String(port)))
    if (['boot', 'pc', 'app'].includes(id)) {
      assert.ok(service(id).command.includes(String(port)))
      assert.ok(service(id).health.command.includes(':' + port + '/'))
    }
  }
  assert.match(service('postgres').command, /:15432:5432 /)
  assert.match(service('redis').command, /:16379:6379 /)
  assert.match(service('boot').command, /:15432\/mugsun .*REDIS_PORT=16379 /)
  assert.match(run.smokeChecks.find(s => s.id === 'actuator').command, /:18080\/actuator/)
  assert.equal(plan({ pc: 65535 }).ports.boot, 8080)
  assert.equal(plan().ports.pc, 3006)
  for (const invalid of [null, [], { boot: 'v1' }, { boot: 0 }, { pc: -1 }, { app: 65536 },
    { pc: 1.5 }, { other: 1234 }, { pc: 8080 }, { postgres: 1234, app: 1234 }]) {
    assert.equal(handleRequest(call('boot_playbook', { workspaceRoot, ports: invalid })).error.code, -32602)
  }
})

test('generated readiness probes reject redirects, misleading HTML and unhealthy responses', async t => {
  const { workspaceRoot } = bootFixture(t)
  const plan = data(handleRequest(call('boot_playbook', { workspaceRoot })))
  const health = id => plan.steps.find(step => step.id === id)?.health ?? plan.smokeChecks.find(s => s.id === id)
  let response
  const mock = createServer((_, res) => {
    res.writeHead(response.status, { 'content-type': response.type, location: '/' })
    res.end(response.body)
  })
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  t.after(() => mock.close())
  async function check(id, status, type, body) {
    response = { status, type, body }
    const { command, endpoint } = health(id)
    const local = 'http://127.0.0.1:' + mock.address().port + '/'
    const child = spawn('sh', ['-c', command.replace(endpoint, local)], { cwd: workspaceRoot })
    const [code] = await once(child, 'close')
    return code
  }
  assert.equal(await check('boot', 200, 'application/json', '{"paths":{}}'), 0)
  assert.equal(await check('boot', 200, 'text/html', '<html></html>'), 1)
  assert.equal(await check('pc', 302, 'text/html', ''), 1)
  assert.equal(await check('app', 503, 'text/html', ''), 1)
  assert.equal(await check('app', 200, 'text/html', '<html></html>'), 0)
  assert.equal(await check('actuator', 403, 'application/json', '{}'), health('actuator').skipExitCode)
  assert.equal(await check('actuator', 200, 'application/json', '{"status":"DOWN"}'), 1)
  assert.equal(await check('actuator', 200, 'application/json', '{"status":"UP"}'), 0)
  assert.equal(await check('openapi', 200, 'application/json', '{"paths":{}}'), 1)
})

test('boot inspection rejects malformed or linked manifests and missing scripts', t => {
  const workspaceRoot = sandbox(t)
  const manifest = put(workspaceRoot, 'mugsun-app/package.json', '{')
  const plan = () => data(handleRequest(call('boot_playbook', { workspaceRoot })))
  assert.match(plan().blockers.join(' '), /mugsun-app/)
  rmSync(manifest)
  symlinkSync(put(workspaceRoot, 'other.json', { scripts: { dev: 's1' } }), manifest)
  assert.match(plan().blockers.join(' '), /mugsun-app/)
  rmSync(manifest)
  put(workspaceRoot, 'mugsun-app/package.json', { scripts: { start: 's1' } })
  assert.match(plan().blockers.join(' '), /dev:h5/)
})

test('inspectors handle single roots, fallback T versions, map icons and cheap fuzzy UI discovery', t => {
  const { workspaceRoot, bootDir, pcDir, mobileDir } = fixtures(t)
  for (const name of ['cloud', 'core', 'uniappx-ui', 'uniappx-sdk', 'track', 'docs', 'skills']) {
    put(workspaceRoot, 'mugsun-' + name + '/plugin.json', { version: 'v1' })
  }
  assert.equal(inspectWorkspace(workspaceRoot).repos.length, 10)
  assert.equal(inspectWorkspace(pcDir).repos.length, 1)
  assert.equal(inspectWorkspace(pcDir).repos[0].version, 'v1')
  const dir = join(workspaceRoot, 's1')
  put(dir, main + '/resources/db/track/migration/T4__s1.sql', '')
  put(dir, main + '/resources/db/migration/V5__s1.sql', "INSERT INTO sys_menu VALUES ('9007199254740993', 'v1');")
  const fallback = inspectBootContracts(dir)
  assert.equal(fallback.flyway.maxT, 4)
  assert.equal(fallback.sysMenu.suggestedNextId, '9007199254740994')
  assert.equal(inspectBootContracts(bootDir).flyway.maxV, 12)
  for (const map of [{ ri: { 'edit-line': {} } }, { 'ri:edit-line': {} }, { ri: { icons: { 'edit-line': {} } } }]) {
    put(pcDir, 'src/assets/icons/offline-icons.json', map)
    assert.deepEqual(inspectPcCatalog(pcDir, { iconQuery: 'EDIT' }).icons.items, ['ri:edit-line'])
  }
  put(mobileDir, 'uni_modules/ms-ui/web-types.json', '{')
  assert.equal(inspectUiComponent(mobileDir, 'ms-lis', { limit: 1 }).candidates.length, 1)
  assert.equal(inspectUiComponent(mobileDir, 'lstpg').candidates[0].name, 'ms-list-page')
})

test('MCP dry run, apply, complete checker sweep, locale merge and permission contracts', t => {
  const { bootDir, pcDir, mobileDir } = fixtures(t)
  const args = { ...spec, name: 'purchase_order', bootDir, pcDir, mobileDir }
  const preview = data(rpc(call('scaffold_feature', { ...args, apply: true, dryRun: true }))[0])
  assert.equal(preview.written.length, 0)
  assert.ok(preview.files.every(file => file.action === 'merge' || !existsSync(file.path)))
  const result = data(rpc(call('scaffold_feature', { ...args, apply: true }))[0])
  assert.equal(result.dryRun, false)
  assert.equal(result.written.length, 18)
  assert.equal(result.migrationVersion, 13)
  assert.equal(result.snippets.tenantPackageModules, 'GATED.put("/biz/purchase-order", Set.of("PurchaseOrder"));')
  assert.match(result.snippets.sysMenuSql, /VALUES \(202,/)
  assert.match(result.snippets.bootI18nEn, /purchaseOrder.invalid.orderCode=/)
  const checks = rpc(...result.written.map(filePath => call('check_file', { filePath }))).map(data)
  assert.equal(checks.length, result.written.length)
  for (const check of checks) {
    assert.ok(check.ok, basename(check.file))
    assert.deepEqual(check.violations, [], basename(check.file))
  }
  const find = suffix => read(result.written.find(path => path.endsWith(suffix)))
  const sql = result.files.filter(file => file.path.endsWith('.sql'))
  assert.equal(sql.length, 6)
  for (const file of sql) {
    assert.match(file.path, /V13__purchase_order\.sql$/)
    if (/migration(?:-sqlserver)?\//.test(file.path)) assert.match(file.content, /WHERE is_deleted = 0/)
    else assert.equal(file.content.match(/CASE WHEN is_deleted = 0 THEN/g).length, 2)
  }
  assert.match(find('migration-oracle/V13__purchase_order.sql'), /id NUMBER\(19\) PRIMARY KEY/)
  assert.match(find('PurchaseOrderService.java'), /sanitizeForUpdate\(\)/)
  assert.match(find('PurchaseOrderController.java'), /@SaCheckPermission\("biz:purchase-order:remove"\)/)
  assert.match(find('PurchaseOrderServiceTest.java'), /assertThatThrownBy/)
  assert.match(find('index.vue'), /persistKey: 'purchaseOrderTable'/)
  assert.match(find('purchase-order-dialog.vue'), /:close-on-click-modal="false"/)
  assert.match(find('index.uvue'), /#overlay/)
  assert.equal(JSON.parse(find('zh.json')).pages.biz.s1, 'v1')
  assert.equal(JSON.parse(find('en.json')).pages.biz.s2, 'v1')
  for (const lang of ['zh', 'en']) {
    assert.deepEqual(JSON.parse(find(lang + '.json')).pages.biz.purchaseOrder, result.i18nPatch[lang].pages.biz.purchaseOrder)
  }
  const { zh, en } = result.i18nPatch
  assert.equal(JSON.stringify(zh, (_, v) => typeof v === 'string' ? '' : v),
    JSON.stringify(en, (_, v) => typeof v === 'string' ? '' : v))
  assert.doesNotMatch(JSON.stringify(en), /[^\x00-\x7F]/)
})

test('all six generated SQL outputs preserve the repository converter predicates', t => {
  const outDir = sandbox(t)
  const result = scaffoldFeature({ ...spec, targets: ['boot'], apply: true, outDir })
  const sql = result.written.filter(path => path.endsWith('.sql'))
  const python = `
from pathlib import Path
import runpy, sys
api = runpy.run_path('skills/mugsun-db/scripts/convert-new.py')
paths = [Path(p) for p in sys.argv[1:]]
pg = api['validate_sql']('PG', paths[0].read_bytes())
names = {'opengauss': 'og'}
outputs = []
for dialect in api['DIALECTS']:
    folder = 'migration-' + names.get(dialect, dialect)
    path = next(p for p in paths if p.parent.name == folder)
    outputs.append((path, path.read_bytes()))
assert not api['audit'](paths[0].name, pg, outputs, diff=False)
`
  const run = spawnSync('python3', ['-B', '-c', python, ...sql], { cwd: root, encoding: 'utf8', timeout: 10000 })
  if (run.error?.code === 'ENOENT') return t.skip('No Python interpreter for optional converter integration')
  assert.equal(run.status, 0, run.stderr?.slice(-500))
})

test('custom fields, reserved columns, non-tenant targets and safe apply preflight', t => {
  const outDir = sandbox(t)
  const options = { ...spec, domain: 'system', modulePackage: 's1.s2', tenantScoped: false, migrationVersion: 15,
    outDir, dryRun: false, writeDialects: false, routeName: 'PurchaseList', enTitle: '采购单',
    fields: [{ name: 'mode', column: 'group', enLabel: '类型', required: true },
      { name: 'quantity', type: 'number' }, { name: 'dueDate', type: 'date' }] }
  const plan = scaffoldFeature(options)
  assert.ok(plan.dryRun)
  assert.equal(plan.files.filter(file => file.path.endsWith('.sql')).length, 1)
  const sql = plan.files.find(file => file.path.endsWith('.sql')).content
  assert.doesNotMatch(sql, /tenant_id/)
  assert.match(sql, /item_group VARCHAR/)
  assert.doesNotMatch(JSON.stringify(plan.i18nPatch.en), /[^\x00-\x7F]/)
  assert.match(plan.files[0].content, /@Column\("item_group"\)/)
  assert.match(plan.files[0].content, /java.math.BigDecimal/)
  assert.ok(!existsSync(plan.files[0].path))
  assert.throws(() => scaffoldFeature({ name: '../s1', outDir, apply: true }), /Invalid/)
  assert.throws(() => scaffoldFeature({ ...spec, apply: true }), /requires/)
  assert.throws(() => scaffoldFeature({ ...spec, fields: [{ name: 'id' }] }), /Reserved/)
  put(outDir, 'mugsun-app/pages/purchase-order/index.uvue', 'v1')
  assert.throws(() => scaffoldFeature({ ...options, apply: true }), /differs/)
  assert.ok(!existsSync(plan.files[0].path))
})

for (const [type, source, rule] of [
  ['sql', '-- v1', 'empty-sql'],
  ['ts', 'let v1: any', 'no-explicit-any'],
  ['uvue', '<style>.v1 { display: grid }</style>', 'vapor-display']
]) {
  test(`check_file with external: false checks ${type} without spawning a process`, t => {
    const dir = sandbox(t)
    const filePath = put(dir, 's1.' + type, source)
    const eslint = join(dir, 'node_modules/.bin/eslint')
    if (type === 'ts') {
      put(dir, 'package.json', { name: 'v1' })
      // Make ESLint discoverable without installing or writing a binary.
      const stat = fs.statSync
      t.mock.method(fs, 'statSync', (path, ...args) => stat(path === eslint ? filePath : path, ...args))
    }
    if (type === 'uvue') put(dir, 'uni_modules/ms-ui/scripts/ms-ui-doctor.mjs', '// v1')
    const run = t.mock.method(childProcess, 'spawnSync', () => ({ error: { code: 'ENOENT' } }))
    syncBuiltinESMExports()
    try {
      const args = { filePath, external: false, lint: true, doctor: true }
      const result = data(handleRequest(call('check_file', args)))
      assert.equal(run.mock.callCount(), 0)
      assert.equal(result.engine, 'builtin')
      assert.equal(result.ok, false)
      assert.deepEqual(result.violations.map(v => v.rule), [rule])

      // Confirm the same fixture reaches its tool with default options.
      data(handleRequest(call('check_file', { filePath })))
      assert.equal(run.mock.callCount(), 1)
      const expected = { sql: 'python3', ts: eslint, uvue: process.execPath }
      assert.equal(run.mock.calls[0].arguments[0], expected[type])
    } finally {
      t.mock.restoreAll()
      syncBuiltinESMExports()
    }
  })
}

test('checker catches actionable violations at source positions and ignores comments', t => {
  const dir = sandbox(t)
  const cases = [
    ['s1.vue', `<!-- <ElDialog> -->
<template><ElDialog><ElButton type="danger">s1</ElButton></ElDialog></template>
<script setup lang="ts">
  // const s: any = crypto.randomUUID()
  const s: any = { persistKey: 's1:v1', id: crypto.randomUUID(), color: '#abc' }
</script>
<style>/* #fff */ :deep(.s1) { color: #aabbcc; }</style>`,
      ['dialog-modal', 'destructive-permission', 'no-explicit-any', 'persist-key', 'trace-id', 'no-hex', 'scoped-deep', 'no-hex']],
    ['s1.scss', '// #fff\n.s1 { color: #abc; /* #123 */ }', ['no-hex']],
    ['s1.sql', `-- CREATE TABLE s1 (level INT);
CREATE TABLE s1 (id BIGINT PRIMARY KEY, mode VARCHAR(10) DEFAULT '' NOT NULL, is_deleted SMALLINT);
CREATE UNIQUE INDEX uk_s1 ON s1 (id);`, ['reserved-column', 'oracle-empty-default', 'live-unique-index']],
    ['s2.sql', '/* s1 */', ['empty-sql']],
    ['S1.java', `import com.s1.mapper.S1Mapper;
@RestController class S1Controller {
  public S1Controller() {}
  public S1Controller(String s1) {}
  @GetMapping public void list() {}
  @Transactional public void save() { if (true) { httpClient.send(); } }
  // @Transactional public void skip() { oss.put(); }
}
@Table("s1") class S1 {}`, ['controller-mapper', 'bean-constructor', 'endpoint-auth', 'transaction-io', 'base-entity']],
    ['s1.uvue', `<template><ms-page><template #overlay><view class="allowed" /></template></ms-page></template>
<style>
/* .s1 { display: grid; } */
.allowed { position: fixed; }
.s1 .s2 { width: calc(1px); display: grid; position: fixed; z-index: -1; }
</style>`, ['vapor-selector', 'vapor-calc', 'vapor-display', 'vapor-position', 'vapor-z-index']]
  ]
  for (const [name, source, rules] of cases) {
    const file = put(dir, name, source)
    const result = checkFile(file)
    assert.equal(result.ok, false)
    assert.deepEqual(result.violations.map(issue => issue.rule), rules, name)
    for (const issue of result.violations) {
      assert.ok(issue.line >= 1 && issue.column >= 1 && issue.fixHint && issue.message)
      assert.ok(!source.split('\n')[issue.line - 1].trim().startsWith('//'))
    }
    if (name === 's1.scss') {
      assert.equal(result.violations[0].line, 2)
      assert.equal(result.violations[0].column, 14)
    }
  }
})

test('destructive Vue clicks require permission on the same button', t => {
  const dir = sandbox(t)
  const file = put(dir, 's1.vue', [
    '<template>',
    '  <ElButton @click="removeItem" />',
    '  <el-button @click.stop="deleteRow(row)" />',
    '  <ElButton v-on:click.prevent="actions.resetPassword" />',
    "  <el-button @click='disableUser(s1)' />",
    '  <ElButton @click="handleDelete" />',
    '  <ElButton @click="cancel" />',
    '  <ElButton @click="handleSearch" :disabled="disableUser" />',
    '  <ElButton @click="resetFilters" />',
    "  <ElButton @click=\"handleSearch('delete')\" />",
    '  <ElButton data-gate-ignore="shell" type="danger" @click="cancel" />',
    '  <ElButton v-perm="s1" @click="removeItem" />',
    '  <ElButton v-if="hasPerm(s1)" @click="deleteRow" />',
    '  <ElButton @click="showDisabledUsers" />',
    '</template>'
  ].join('\n'))
  const result = checkFile(file, { external: false })
  assert.deepEqual(result.violations.map(v => [v.line, v.column, v.rule]),
    [2, 3, 4, 5, 6].map(line => [line, 3, 'destructive-permission']))
})

test('Java comments and literals cannot add findings or shift active code', t => {
  const dir = sandbox(t)
  const source = [
    '// import s1.mapper.S1Mapper;',
    '/* import s1.mapper.S2Mapper; */',
    '@RestController class S1Controller {',
    '  @Transactional void save() {',
    '    /* }',
    '       ossClient.put(); */',
    '    // httpClient.send();',
    '    String s1 = "/* ossClient.put(); */";',
    '    String s2 = """',
    '      "v1',
    '      /* v1 */ ossClient.put();',
    '      v1" // }',
    '      ossClient.put();',
    '      """;',
    '  }',
    '}'
  ].join('\n')
  assert.deepEqual(checkFile(put(dir, 'S1.java', source)).violations, [])
  const active = source.replace('// import', '   import').replace('// httpClient', '   httpClient')
  assert.deepEqual(checkFile(put(dir, 'S2.java', active)).violations.map(v => [v.rule, v.line, v.column]),
    [['controller-mapper', 1, 4], ['transaction-io', 7, 8]])
})

test('a renamed project discovers each local linter at its nearest package root', t => {
  const dir = join(sandbox(t), 'admin-copy')
  mkdirSync(join(dir, '.git'), { recursive: true })
  const child = join(dir, 'packages', 's1')
  const file = put(child, 'src/s1.vue', '<template><div /></template>')
  for (const [root, engine, field] of [[dir, 'eslint', 'messages'], [child, 'stylelint', 'warnings']]) {
    put(root, 'node_modules/.bin/' + engine, `#!/usr/bin/env node
const path = require('node:path')
const args = process.argv.slice(2)
if (process.cwd() !== path.resolve(__dirname, '../..') || args.length !== 3 || !args[2].endsWith('s1.vue')) process.exit(2)
console.log(JSON.stringify([{ ${field}: [] }]))
`, 0o755)
  }
  assert.equal(checkFile(file).engine, 'builtin')
  put(dir, 'package.json', { name: 's1' })
  assert.equal(checkFile(file).engine, 'builtin+eslint')
  put(child, 'package.json', { name: 's2' })
  const checked = checkFile(file)
  assert.equal(checked.engine, 'builtin+eslint+stylelint')
  assert.deepEqual(checked.violations, [])
  assert.equal(checkFile(file, { lint: false }).engine, 'builtin')
  mkdirSync(join(child, '.git'))
  assert.equal(checkFile(file).engine, 'builtin+stylelint')
})

test('incremental local runners receive only the selected file, parse diagnostics and time out', t => {
  const dir = sandbox(t)
  const pc = join(dir, 'mugsun-pc')
  put(pc, 'package.json', { name: 's1' })
  const file = put(pc, 'src/s1.vue', '<template><ElDialog /></template>')
  const bin = name => 'node_modules/.bin/' + name
  for (const [name, flag, stream] of [['eslint', '--format', 'stdout'], ['stylelint', '--formatter', 'stderr']]) {
    put(pc, bin(name), `#!/usr/bin/env node
const args = process.argv.slice(2)
if (args.length !== 3 || args[0] !== '${flag}' || args[1] !== 'json' || !args[2].endsWith('s1.vue')) process.exit(2)
const issue = { line: 1, column: 2, ruleId: 's1', message: 'v1', severity: 2, suggestions: [{ desc: 's2' }] }
process.${stream}.write(JSON.stringify([{ ${name === 'eslint' ? 'messages' : 'warnings'}: [issue] }]))
process.exitCode = 1
`, 0o755)
  }
  const result = checkFile(file)
  assert.equal(result.engine, 'builtin+eslint+stylelint')
  assert.ok(result.violations.some(r => r.rule === 'dialog-modal'))
  for (const name of ['eslint', 'stylelint']) {
    assert.equal(result.violations.find(issue => issue.rule === name + '/s1').fixHint, 's2')
  }
  assert.equal(checkFile(file, { external: false }).engine, 'builtin')
  const page = put(dir, 'pages/s1.uvue', '<template><ms-page /></template>')
  const doctor = 'uni_modules/ms-ui/scripts/ms-ui-doctor.mjs'
  put(dir, doctor, `console.log(JSON.stringify({ issues: [{ line: 1, rule: 's1', message: 'v1' }] }))`)
  assert.equal(checkFile(page).violations[0].rule, 'ms-ui-doctor/s1')
  assert.equal(checkFile(page, { doctor: false }).ok, true)
  put(dir, doctor, 'setTimeout(() => {}, 5000)')
  assert.match(checkFile(page, { timeoutMs: 100 }).violations[0].message, /timed out/)
})

test('CLI lists, inspects, previews, applies and respects explicit dry-run', t => {
  const outDir = sandbox(t)
  assert.match(node([cli, '--help']), /--apply/)
  assert.match(node([cli, '--list-recipes']), /cloud-inner-rpc/)
  assert.equal(JSON.parse(node([cli, '--list-recipes', '--json'])).length, 8)
  assert.equal(JSON.parse(node([cli, '--recipe', 'tree-table', '--json'])).id, 'tree-table')
  const args = [cli, '--name', spec.name, '--title', spec.title, '--en', spec.enTitle, '--out', outDir]
  const plan = JSON.parse(node([...args, '--dry-run', '--json']))
  assert.equal(plan.files.length, 16)
  assert.equal(plan.migrationVersion, 99)
  assert.match(node([...args, '--apply', '--dry-run']), /Dry run/)
  assert.ok(!existsSync(plan.files[0].path))
  assert.match(node([...args, '--apply']), /Applied/)
  for (const file of plan.files) assert.equal(read(file.path), file.content)
})

test('generated Java units parse with the JDK without a project classpath', t => {
  const dir = sandbox(t)
  const parser = put(dir, 'Parse.java', `
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.tools.*;
import com.sun.source.util.JavacTask;

class Parse {
    public static void main(String[] files) throws Exception {
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        DiagnosticCollector<JavaFileObject> errors = new DiagnosticCollector<>();
        try (var manager = compiler.getStandardFileManager(errors, null, StandardCharsets.UTF_8)) {
            JavacTask task = (JavacTask) compiler.getTask(null, manager, errors,
                List.of("-proc:none"), null, manager.getJavaFileObjects(files));
            task.parse();
            for (var issue : errors.getDiagnostics()) {
                if (issue.getKind() == Diagnostic.Kind.ERROR) {
                    throw new AssertionError(issue.getCode() + " at line " + issue.getLineNumber());
                }
            }
        }
    }
}
`)
  const paths = [spec, { name: 's1', tenantScoped: false, fields: [{ name: 'dueDate', type: 'date' }] }]
    .flatMap(options => scaffoldFeature({ ...options, targets: ['boot'] }).files)
    .filter(file => file.path.endsWith('.java')).map(file => put(dir, file.relativePath, file.content))
  assert.equal(paths.length, 10)
  const run = spawnSync('java', ['-XX:-UsePerfData', '-Djava.io.tmpdir=' + dir, '--source', '11', parser, ...paths],
    { cwd: dir, encoding: 'utf8', timeout: 15000 })
  if (run.error?.code === 'ENOENT' || /Unable to locate a Java Runtime/.test(run.stderr)) return t.skip('JDK unavailable')
  assert.equal(run.status, 0, run.stderr?.slice(0, 300))
})

test('generated TypeScript parses and the emitted API preserves its wire contract', async t => {
  const { stripTypeScriptTypes } = await import('node:module')
  if (!stripTypeScriptTypes) return t.skip('Requires the built-in TypeScript parser on Node 22.13+')
  const plan = scaffoldFeature(spec)
  const dir = sandbox(t)
  const sources = plan.files.filter(file => /\.(?:ts|vue|uvue)$/.test(file.path))
  assert.equal(sources.length, 5)
  for (const source of sources) {
    const script = source.content.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? source.content
    const js = stripTypeScriptTypes(script)
    assert.equal(node(['--check', '--input-type=module'], js), '')
    if (!source.relativePath.startsWith('src/api/')) continue
    put(dir, 'http.mjs', 'export default { get: arg => arg, post: arg => arg }')
    const file = put(dir, 'api.mjs', js.replace("'@/utils/http'", "'./http.mjs'"))
    const api = await import(file)
    const base = '/api/biz/purchase-order/'
    const params = { pageNum: 1, pageSize: 20, keyword: 's1' }
    assert.deepEqual(api.fetchPurchaseOrderPage(params), { url: base + 'page', params })
    const id = '9007199254740993'
    const payload = api.fetchSavePurchaseOrder({ id, orderCode: 'v1', tenantId: 's1', createTime: 's1' })
    assert.deepEqual(JSON.parse(JSON.stringify(payload)), { url: base + 'submit', data: { id, orderCode: 'v1' } })
    assert.deepEqual(api.fetchRemovePurchaseOrder(id), { url: base + 'remove', data: [id] })
  }
})

test('repeat applies cannot silently duplicate Flyway tables or shadow Java migrations', t => {
  const { bootDir } = fixtures(t)
  const args = { ...spec, targets: ['boot'], bootDir, apply: true }
  assert.throws(() => scaffoldFeature({ ...args, migrationVersion: 12 }), /version is already in use/)
  const first = scaffoldFeature(args)
  assert.equal(first.migrationVersion, 13)
  assert.throws(() => scaffoldFeature(args), /already has a Flyway migration/)
  assert.equal(inspectBootContracts(bootDir).flyway.maxV, 13)
  const same = scaffoldFeature({ ...args, migrationVersion: 13 })
  assert.equal(same.written.length, 0)
})

test('malformed paired locales stop apply before any write and opt-out preserves both files', t => {
  const { pcDir } = fixtures(t)
  const args = { ...spec, targets: ['pc'], pcDir, apply: true }
  const zh = join(pcDir, 'src/locales/langs/zh.json')
  const original = read(zh)
  const en = put(pcDir, 'src/locales/langs/en.json', '{')
  assert.throws(() => scaffoldFeature(args), SyntaxError)
  assert.equal(read(zh), original)
  assert.ok(!existsSync(join(pcDir, 'src/api/purchase-order.ts')))
  const result = scaffoldFeature({ ...args, mergeLocales: false })
  assert.equal(result.written.length, 4)
  assert.equal(read(zh), original)
  assert.equal(read(en), '{')
})

test('PC forms copy CrudRow on open and submit a typed snapshot without stale imports', () => {
  const { files } = scaffoldFeature({ ...spec, targets: ['pc'] })
  const view = files.find(file => file.path.endsWith('/index.vue')).content
  const dialog = files.find(file => file.path.endsWith('-dialog.vue')).content
  assert.doesNotMatch(view, /\b(?:h|hasPerm)\b|v-model:row|\bany\b/)
  assert.match(view, /:row="currentRow"/)
  assert.match(view, /v-perm="'biz:purchase-order:remove'"[\s\S]*?data-gate-action="delete"/)
  assert.match(view, /function removeRow\(row: CrudRow\)/)
  assert.match(view, /typeof row\.id === 'string' \|\| typeof row\.id === 'number'/)
  assert.match(dialog, /import type { CrudRow } from '@\/hooks\/core\/useCrud'/)
  assert.match(dialog, /defineProps<\{[\s\S]*?\brow: CrudRow\b/)
  assert.match(dialog, /submit: \[row: CrudRow\]/)
  assert.match(dialog, /reactive<PurchaseOrderRow>\(\{\}\)/)
  assert.match(dialog, /watch\(\s*\[dialogVisible, \(\) => props\.row\]/)
  assert.match(dialog, /Object\.assign\(formModel, toPurchaseOrderRow\(row\)\)/)
  assert.match(dialog, /emit\('submit', \{ \.\.\.formModel \}\)/)
  assert.doesNotMatch(dialog, /v-model="(?:props\.)?row\.|\bany\b/)
})

test('PC templates keep the 100-column, LF, no-trailing-comma and no-script-semicolon rules', () => {
  const custom = { ...spec, domain: 'system', fields: [
    { name: 'orderCode', required: true }, { name: 'quantity', type: 'number' }, { name: 'dueDate', type: 'date' }
  ] }
  for (const args of [spec, { name: 's1' }, custom]) {
    const { files } = scaffoldFeature({ ...args, targets: ['pc'] })
    if (args === custom) {
      const view = files.find(file => file.relativePath.endsWith('/index.vue')).content
      assert.doesNotMatch(view, /\bsearchParams\b/)
    }
    for (const { relativePath, content } of files) {
      assert.ok(content.endsWith('\n'))
      assert.doesNotMatch(content, /\r|\t|[ \t]+$|,\s*[}\])]|#[\da-f]{3,8}\b/im)
      for (const [i, line] of content.split('\n').entries()) {
        assert.ok(line.length <= 100, relativePath + ' line ' + (i + 1) + ' has ' + line.length + ' columns')
      }
      const script = content.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? content
      assert.doesNotMatch(script, /;|from\s+"/)
      if (relativePath.endsWith('/index.vue')) {
        assert.match(content, /<style scoped lang="scss">[\s\S]*?min-width: 0;\s*color: var\(--el-text-color-primary\);/)
      }
    }
  }
})

test('Boot uses deterministic tenant lifecycle, bounded deletion and clean imports', () => {
  for (const tenantScoped of [true, false]) {
    const { files } = scaffoldFeature({ ...spec, targets: ['boot'], tenantScoped })
    const unit = files.find(file => file.path.endsWith('ServiceTest.java')).content
    const service = files.find(file => file.path.endsWith('Service.java')).content
    assert.doesNotMatch(unit, /mockStatic|MockedStatic/)
    if (tenantScoped) {
      assert.match(unit, /@BeforeEach\s+void \w+\(\) \{\s*TenantContext\.set\("s1"\);/)
      assert.match(unit, /@AfterEach\s+void \w+\(\) \{\s*TenantContext\.clear\(\);/)
    } else {
      assert.doesNotMatch(unit + service, /TenantContext|BeforeEach|AfterEach/)
    }
    assert.match(service, /remove\(List<Long> ids\) \{\s*PageBounds\.requireBatchLimit\(ids\);/)
    for (const { content } of files.filter(file => file.path.endsWith('.java'))) {
      for (const [group] of content.matchAll(/^(?:import [^\n]+;\n)+/gm)) {
        const lines = group.trim().split('\n')
        assert.deepEqual(lines, [...new Set(lines)].sort())
        for (const line of lines) {
          const name = line.split('.').at(-1).slice(0, -1)
          assert.ok(content.split(name).length > 2, 'Unused Java import ' + name)
        }
      }
    }
  }
})

test('soft-delete uniqueness guards every key for all dialects, with and without tenant scope', () => {
  for (const tenantScoped of [true, false]) {
    const { files } = scaffoldFeature({ ...spec, targets: ['boot'], tenantScoped })
    const sql = files.filter(file => file.relativePath.endsWith('.sql'))
    assert.equal(sql.length, 6)
    for (const { content, relativePath } of sql) {
      const oracle = relativePath.includes('migration-oracle/')
      assert.ok(content.includes('id ' + (oracle ? 'NUMBER(19)' : 'BIGINT') + ' PRIMARY KEY'))
      assert.equal(content.includes('tenant_id'), tenantScoped)
      assert.doesNotMatch(content, /DEFAULT\s*''|^[ \t]+(?:mode|type|order|group|key|value|level|size|desc)\s+/im)
      const keys = tenantScoped ? ['tenant_id', 'order_code'] : ['order_code']
      const index = content.split('CREATE UNIQUE INDEX')[1]
      if (/migration(?:-sqlserver)?\//.test(relativePath)) {
        assert.ok(index.includes(keys.join(',\n    ') + '\n) WHERE is_deleted = 0;'))
      } else {
        for (const key of keys) assert.ok(index.includes('CASE WHEN is_deleted = 0 THEN ' + key + ' END'))
      }
    }
  }
})

test('missing and failed linters preserve built-in findings and report degraded checks', t => {
  const pc = join(sandbox(t), 'mugsun-pc')
  put(pc, 'package.json', { name: 's1' })
  const path = put(pc, 'src/s1.ts', '// s1\nconst s1: any = 1\n')
  const builtin = checkFile(path)
  assert.equal(builtin.engine, 'builtin')
  assert.equal(builtin.ok, false)
  const issue = builtin.violations[0]
  assert.equal(issue.rule, 'no-explicit-any')
  assert.equal(issue.line, 2)
  assert.equal(issue.column, 9)
  for (const output of ['Missing .auto-import.json', '[]', '{}']) {
    put(pc, 'node_modules/.bin/eslint', `#!/usr/bin/env node
console.error('${output}')
process.exitCode = 2
`, 0o755)
    const failed = checkFile(path)
    assert.equal(failed.engine, 'builtin')
    assert.equal(failed.ok, false)
    assert.deepEqual(failed.violations.find(v => v.rule === issue.rule), issue)
    const warning = failed.violations.find(v => v.rule === 'eslint/execution')
    assert.equal(warning.severity, 'warning')
    assert.ok(warning.fixHint && warning.message)
  }
  const clean = checkFile(put(pc, 'src/s2.ts', 'export const s2 = 1\n'))
  assert.equal(clean.engine, 'builtin')
  assert.equal(clean.violations[0].severity, 'warning')
})

test('ESLint and Stylelint keep positions, severities, rules and suggested fixes', t => {
  const pc = join(sandbox(t), 'mugsun-pc')
  put(pc, 'package.json', { name: 's1' })
  const file = put(pc, 'src/s1.vue', '<template>\n  <div />\n</template>\n<style>\n.s1 {}\n</style>')
  put(pc, 'node_modules/.bin/eslint', `#!/usr/bin/env node
console.log(JSON.stringify([{ messages: [{ ruleId: 's1', line: 2, column: 3, severity: 2,
  message: 'v1', suggestions: [{ desc: 's1' }] }] }]))
process.exitCode = 1
`, 0o755)
  put(pc, 'node_modules/.bin/stylelint', `#!/usr/bin/env node
console.error(JSON.stringify([{ warnings: [{ rule: 's2', line: 5, column: 1, severity: 'warning',
  text: 'v2', fixHint: 's2' }] }]))
`, 0o755)
  const result = checkFile(file)
  assert.equal(result.ok, false)
  assert.deepEqual(result.violations, [
    { line: 2, column: 3, rule: 'eslint/s1', severity: 'error', message: 'v1', fixHint: 's1' },
    { line: 5, column: 1, rule: 'stylelint/s2', severity: 'warning', message: 'v2', fixHint: 's2' }
  ])
})

test('S01 Vue setup uses explicit ID primitives without ambient ApiId', () => {
  const { files } = scaffoldFeature({ ...spec, targets: ['pc'] })
  const views = files.filter(file => file.path.endsWith('.vue'))
  assert.equal(views.length, 2)
  for (const view of views) assert.doesNotMatch(view.content, /\bApiId\b/)
  assert.match(views.find(file => file.path.endsWith('index.vue')).content, /ref<string \| number>\(\)/)
})

test('S02 caller-selected aliases resolve once while managed symlinks and traversal fail', t => {
  const dir = sandbox(t)
  const actual = join(dir, 's1')
  const alias = join(dir, 's2')
  mkdirSync(actual)
  symlinkSync(actual, alias, 'dir')
  for (const [i, options] of [
    { outDir: join(alias, 'v1', 'out') },
    { bootDir: join(alias, 'v2', 'boot'), pcDir: join(alias, 'v2', 'pc'), mobileDir: join(alias, 'v2', 'mobile') }
  ].entries()) {
    const result = scaffoldFeature({ ...spec, ...options, apply: true })
    assert.ok(result.written.length > 0)
    for (const file of result.written) assert.ok(realpathSync(file).startsWith(join(realpathSync(actual), 'v' + (i + 1))))
  }
  assert.throws(() => scaffoldFeature({ ...spec, outDir: alias + '/../s1', apply: true }), /root/)
  const pcDir = join(alias, 'v3')
  mkdirSync(pcDir)
  symlinkSync(actual, join(pcDir, 'src'), 'dir')
  const pc = { ...spec, pcDir, apply: true, targets: ['pc'] }
  assert.throws(() => scaffoldFeature(pc), /symbolic link/)
  fs.unlinkSync(join(pcDir, 'src'))
  const original = put(dir, 's1.ts', 'v1')
  mkdirSync(join(pcDir, 'src/api'), { recursive: true })
  symlinkSync(original, join(pcDir, 'src/api/purchase-order.ts'))
  assert.throws(() => scaffoldFeature(pc), /symbolic link/)
  assert.equal(read(original), 'v1')
  const outDir = join(alias, 'v4')
  mkdirSync(outDir)
  symlinkSync(actual, join(outDir, 'mugsun-boot'), 'dir')
  assert.throws(() => scaffoldFeature({ ...spec, outDir, apply: true }), /symbolic link/)
})

test('S03 translation merge accepts identical leaves and rejects value and shape conflicts by path', t => {
  const { pcDir } = fixtures(t)
  const args = { ...spec, targets: ['pc'], pcDir, apply: true }
  const zh = join(pcDir, 'src/locales/langs/zh.json')
  const en = join(pcDir, 'src/locales/langs/en.json')
  const original = read(zh)
  const namespace = 'pages.biz.purchaseOrder'
  for (const [value, suffix] of [[{ label: 'v1' }, '.label'], [{ label: {} }, '.label'],
    [{ fields: 'v1' }, '.fields'], ['v1', ''], [[], '']]) {
    const content = JSON.stringify({ pages: { biz: { purchaseOrder: value } } })
    writeFileSync(en, content)
    assert.throws(() => scaffoldFeature(args), error => error.message.includes(namespace + suffix))
    assert.equal(read(en), content)
    assert.equal(read(zh), original)
    assert.ok(!existsSync(join(pcDir, 'src/api/purchase-order.ts')))
  }
  writeFileSync(en, JSON.stringify({ pages: { biz: { purchaseOrder: { label: spec.enTitle, s1: 'v1' } } } }))
  scaffoldFeature(args)
  const page = JSON.parse(read(en)).pages.biz.purchaseOrder
  assert.equal(page.s1, 'v1')
  assert.equal(page.label, spec.enTitle)
  assert.ok(page.fields.orderCode)
})

test('S03 failed second locale write restores bytes and removes only new files and directories', t => {
  const dir = sandbox(t)
  const pcDir = join(dir, 'pc')
  const bootDir = join(dir, 'boot', 'nested')
  const zh = put(pcDir, 'src/locales/langs/zh.json', '\uFEFF{\r\n  "s1":"v1"\r\n}\r\n')
  const en = put(pcDir, 'src/locales/langs/en.json', '{ "s2": "v1" }\n')
  const previous = [zh, en].map(file => readFileSync(file))
  const write = fs.writeFileSync
  let failed = false
  fs.writeFileSync = (path, ...args) => {
    if (!failed && path === realpathSync(en)) {
      failed = true
      assert.ok(existsSync(join(pcDir, 'src/api/purchase-order.ts')))
      assert.notDeepEqual(readFileSync(zh), previous[0])
      write(path, '{')
      throw new Error('s1 interrupted')
    }
    return write(path, ...args)
  }
  syncBuiltinESMExports()
  try {
    assert.throws(() => scaffoldFeature({ ...spec, targets: ['boot', 'pc'], bootDir, pcDir, apply: true }), /s1 interrupted/)
  } finally {
    fs.writeFileSync = write
    syncBuiltinESMExports()
  }
  assert.ok(failed)
  assert.deepEqual([zh, en].map(file => readFileSync(file)), previous)
  assert.deepEqual(fs.readdirSync(dir), ['pc'])
  assert.deepEqual(fs.readdirSync(pcDir), ['src'])
  assert.deepEqual(fs.readdirSync(join(pcDir, 'src')), ['locales'])
})

const migrationLocations = ['migration', 'migration-oracle', 'migration-mysql', 'migration-og', 'migration-dm', 'migration-sqlserver', 'java']

test('S04 Flyway allocation and collisions include each SQL dialect and Java', t => {
  const root = sandbox(t)
  for (const folder of migrationLocations) {
    const bootDir = join(root, folder)
    const path = folder === 'java' ? 'java/db/migration/V25__s1.java' : 'resources/db/' + folder + '/V25__s1.sql'
    put(bootDir, main + '/' + path, '')
    const options = { ...spec, bootDir, targets: ['boot'], writeDialects: false }
    const { flyway } = inspectBootContracts(bootDir)
    assert.equal(flyway.maxV, 25)
    assert.equal(flyway.nextVersion, 26)
    assert.equal(scaffoldFeature(options).migrationVersion, 26)
    assert.throws(() => scaffoldFeature({ ...options, migrationVersion: 25, apply: true }), /already in use/)
    assert.equal(scaffoldFeature({ ...options, apply: true }).migrationVersion, 26)
  }
})

test('S04 multipart V migrations allocate the next major across all dialects and Java', t => {
  const root = sandbox(t)
  for (const folder of migrationLocations) {
    const bootDir = join(root, folder)
    const path = folder === 'java' ? 'java/db/migration/V42.1__extra.java' : 'resources/db/' + folder + '/V42_1__extra.sql'
    put(bootDir, main + '/' + path, '')
    const args = { ...spec, bootDir, targets: ['boot'], writeDialects: false }
    const { flyway } = inspectBootContracts(bootDir)
    assert.equal(flyway.maxV, 42)
    assert.equal(flyway.maxVersion, '42_1')
    assert.equal(flyway.nextVersion, 43)
    assert.equal(scaffoldFeature(args).migrationVersion, 43)
    for (const migrationVersion of [41, 42]) {
      assert.throws(() => scaffoldFeature({ ...args, migrationVersion, apply: true }), /out of order/)
    }
    assert.equal(scaffoldFeature({ ...args, apply: true }).migrationVersion, 43)
  }
})

test('S04 a newer multipart migration supersedes the integer output preview', t => {
  const outDir = sandbox(t)
  const bootDir = join(outDir, 'mugsun-boot')
  const args = { ...spec, outDir, targets: ['boot'] }
  scaffoldFeature({ ...args, migrationVersion: 42, apply: true })
  assert.equal(scaffoldFeature(args).migrationVersion, 42)
  put(bootDir, main + '/resources/db/migration-dm/V042.0_10.00__s1.sql', '')
  put(bootDir, main + '/resources/db/migration-og/V42_0_2__s2.sql', '')
  assert.equal(inspectBootContracts(bootDir).flyway.maxVersion, '42_0_10')
  assert.equal(scaffoldFeature(args).migrationVersion, 43)
  assert.throws(() => scaffoldFeature({ ...args, apply: true }), /already has a Flyway migration/)
})

test('S04 normalized SQL and Java aliases collide with the requested integer before writes', t => {
  const root = sandbox(t)
  for (const file of ['V42__other.sql', 'V042__other.sql', 'V42_0__other.sql', 'V042_00__other.sql',
    'V42.0__other.java', 'V042.0_00__other.java']) {
    const bootDir = join(root, file)
    const folder = file.endsWith('.java') ? 'java/db/migration' : 'resources/db/migration-oracle'
    put(bootDir, join(main, folder, file), '')
    const args = { ...spec, targets: ['boot'], bootDir, migrationVersion: 42, apply: true }
    assert.throws(() => scaffoldFeature(args), /version is already in use/)
    assert.ok(!existsSync(join(bootDir, main, 'resources/db/migration/V42__purchase_order.sql')))
  }
})

test('S04 multipart feature names block a second CREATE TABLE at a newer version', t => {
  const bootDir = sandbox(t)
  put(bootDir, main + '/resources/db/migration-oracle/V42_1__purchase_order.sql', '')
  const args = { ...spec, targets: ['boot'], bootDir, apply: true }
  assert.throws(() => scaffoldFeature({ ...args, migrationVersion: 43 }), /already has a Flyway migration/)
  assert.throws(() => scaffoldFeature(args), /already has a Flyway migration/)
  assert.ok(!existsSync(join(bootDir, main, 'resources/db/migration')))
})

test('S04 multipart T migrations use their own maximum across track and legacy paths', t => {
  const bootDir = sandbox(t)
  const track = 'mugsun-boot-track/src/main/'
  put(bootDir, main + '/resources/db/migration/V3__s1.sql', '')
  put(bootDir, track + 'resources/db/track/migration/T042_1__s1.sql', '')
  put(bootDir, track + 'resources/db/track/migration/V99_1__s1.sql', '')
  put(bootDir, main + '/resources/db/migration/T99_1__s1.sql', '')
  assert.equal(inspectBootContracts(bootDir).flyway.nextTrackVersion, 43)
  put(bootDir, track + 'resources/db/track/migration-mysql/T43.0__s1.sql', '')
  assert.equal(inspectBootContracts(bootDir).flyway.nextTrackVersion, 44)
  put(bootDir, track + 'java/db/track/migration/T44.0_1__s1.java', '')
  assert.equal(inspectBootContracts(bootDir).flyway.nextTrackVersion, 45)
  put(bootDir, main + '/resources/db/track/migration/T45_2__s1.sql', '')
  const { flyway } = inspectBootContracts(bootDir)
  assert.equal(flyway.maxT, 45)
  assert.equal(flyway.maxTrackVersion, '45_2')
  assert.equal(flyway.nextTrackVersion, 46)
  assert.equal(flyway.nextVersion, 4)
})

test('S07 plugin-root argument launches a symlink entrypoint from another working directory', t => {
  const cwd = sandbox(t)
  const config = JSON.parse(read(join(root, '.mcp.json'))).mcpServers.mugsun
  const target = config.args[0].replace('${CLAUDE_PLUGIN_ROOT}', resolve(root))
  const alias = join(cwd, 's1.mjs')
  symlinkSync(target, alias)
  for (const file of [target, alias]) {
    const result = spawnSync(config.command, [file], { cwd, encoding: 'utf8', timeout: 5000,
      input: JSON.stringify(request('ping')) + '\n' })
    assert.equal(result.status, 0)
    assert.deepEqual(JSON.parse(result.stdout), { jsonrpc: '2.0', id: 1, result: {} })
  }
})
