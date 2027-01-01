// Invoked by install.sh after project and skill destination preflight.
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const root = fileURLToPath(new URL('../', import.meta.url))
const [project, mcp, hooks, preview, cleanup] = process.argv.slice(2)
const clean = cleanup === 'true'
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const plans = []

function configure(relative, section, script, update) {
  const file = join(project, relative)
  const target = join(root, script)
  if (!clean && !lstatSync(target).isFile()) throw new Error('Invalid script')
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (stat && !stat.isFile()) throw new Error('Invalid configuration path')
  const data = stat ? JSON.parse(readFileSync(file, 'utf8')) : {}
  if (!object(data) || (section in data && !object(data[section]))) throw new Error('Invalid configuration')
  const entries = data[section] ?? {}
  const before = JSON.stringify(entries)
  update(entries, target)
  if (before === JSON.stringify(entries) && clean) return
  data[section] = entries
  plans.push({ file, data, mode: stat?.mode ?? 0o600, changed: before !== JSON.stringify(entries) })
}

function install() {
  if (mcp === 'true') configure('.mcp.json', 'mcpServers', 'mcp/mugsun-mcp-server.mjs', (servers, path) => {
    const server = { command: 'node', args: [path] }
    if (clean) {
      if (isDeepStrictEqual(servers.mugsun, server)) delete servers.mugsun
    } else if ('mugsun' in servers && !isDeepStrictEqual(servers.mugsun, server)) {
      throw new Error('Conflicting MCP entry')
    } else servers.mugsun = server
  })
  if (hooks === 'true') configure('.claude/hooks.json', 'hooks', 'scripts/post-edit-guard.mjs', (events, path) => {
    const command = 'node "' + path.replace(/["$`\\]/g, '\\$&') + '"'
    const hook = { matcher: 'Write|Edit|MultiEdit', hooks: [{ type: 'command', command }] }
    if (!('PostToolUse' in events)) {
      if (clean) return
      events.PostToolUse = []
    }
    const list = events.PostToolUse
    if (!Array.isArray(list)) throw new Error('Invalid PostToolUse')
    const matches = entry => isDeepStrictEqual(entry, hook)
    if (clean) events.PostToolUse = list.filter(entry => !matches(entry))
    else if (!list.some(matches)) list.push(hook)
  })

  // Validate both files before writing either. Replace via the same filesystem.
  for (const { file, data, mode, changed } of plans) {
    console.log((preview === 'true' ? 'dry-run ' : '') + (clean ? 'clean ' : 'configure ') + file)
    if (preview === 'true' || !changed) continue
    const dir = dirname(file)
    mkdirSync(dir, { recursive: true })
    const stage = mkdtempSync(join(dir, '.mugsun-config-'))
    try {
      const target = join(stage, 'config.json')
      writeFileSync(target, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: mode & 0o777 })
      renameSync(target, file)
    } finally {
      rmSync(stage, { force: true, recursive: true })
    }
  }
}

try {
  install()
} catch {
  // JSON parse errors can contain existing project settings. Never echo them.
  console.error('install.sh: check project config paths, JSON, script targets and conflicting mugsun entries')
  process.exitCode = 2
}
