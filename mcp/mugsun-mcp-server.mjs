#!/usr/bin/env node
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { listRecipes, getRecipe, RECIPES, defaultVisualRoute, visualRoutePattern } from './recipes.mjs'
import { inspectWorkspace, inspectBootContracts, inspectPcCatalog, inspectUiComponent } from './inspectors.mjs'
import { scaffoldFeature } from './scaffolder.mjs'
import { checkFile } from './checker.mjs'
import { bootPlaybook, defaultPorts } from './boot-playbook.mjs'

const string = description => ({ type: 'string', minLength: 1, description })
const boolean = description => ({ type: 'boolean', description })
const integer = (maximum, description) => ({ type: 'integer', minimum: 1, maximum, description })
const choice = values => ({ type: 'string', enum: values })
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })
const limit = integer(200, 'Maximum sample size per category. Exact UI contracts are always complete.')
const recipe = choice(RECIPES.map(entry => entry.id))
const route = {
  ...string('PC page to verify. Supply a literal path starting with / without query, fragment or encoding.'),
  default: defaultVisualRoute, pattern: visualRoutePattern.source
}
const ports = object(Object.fromEntries(Object.entries(defaultPorts).map(([name, value]) =>
  [name, integer(65535, 'Distinct ' + name + ' host port, defaults to ' + value)])))
const bootDir = string('Path to mugsun-boot')
const pcDir = string('Path to mugsun-pc')
const field = object({
  name: string('Lower camelCase field name'), column: string('SQL column in snake_case'),
  type: choice(['string', 'number', 'status', 'text', 'date']), label: string('Chinese field label'),
  enLabel: string('English field label'), required: boolean('Reject absent values'),
  maxLength: integer(4000, 'Maximum string length'), searchable: boolean('Include in keyword or status filters')
}, ['name'])

const registrations = [
  ['inspect_workspace', 'Discover Mugsun checkouts, versions, generators and gates.',
    object({ workspaceRoot: string('Workspace or single checkout, defaults to cwd') }), a => inspectWorkspace(a.workspaceRoot)],
  ['list_recipes', 'List the eight full-stack and UI recipes.', object({}), listRecipes],
  ['get_recipe', 'Get the full layout, states, permissions, file map and guardrails for a recipe.',
    object({ id: recipe }, ['id']), a => getRecipe(a.id)],
  ['inspect_boot_contracts', 'Inspect live Flyway versions, tenant modules, menu IDs and translation keys.',
    object({ bootDir, query: string('Substring of a translation key'), limit }, ['bootDir']), a => inspectBootContracts(a.bootDir, a)],
  ['inspect_pc_catalog', 'Inspect offline icons, semantic tokens, API modules and locale drift.',
    object({ pcDir, iconQuery: string('Icon name substring'), tokenQuery: string('CSS token substring'), limit }, ['pcDir']),
    a => inspectPcCatalog(a.pcDir, a)],
  ['inspect_ui_component', 'Discover ms-ui candidates or retrieve an exact component contract and MP dependencies.',
    object({ uiDir: string('Project containing uni_modules/ms-ui'), query: string('Component name or search term'), limit },
      ['uiDir', 'query']), a => inspectUiComponent(a.uiDir, a.query, a)],
  ['scaffold_feature', 'Preview a CRUD feature with recipe guidance. Writes only with apply true and dryRun omitted or false.',
    object({
      name: string('Feature in kebab-case or snake_case'), title: string('Chinese page title'), enTitle: string('English page title'),
      domain: choice(['biz', 'system']), modulePackage: string('Java package below com.mugsun.boot'),
      tableName: string('SQL table name'), routeName: string('PascalCase route name'), permPrefix: string('Permission prefix'),
      recipe, tenantScoped: boolean('Scope records by tenant, default true'),
      fields: { type: 'array', items: field, minItems: 1 },
      targets: { type: 'array', items: choice(['boot', 'pc', 'mobile']), minItems: 1, uniqueItems: true },
      migrationVersion: integer(2147483647, 'Override the next Flyway version'),
      outDir: string('Parent for generated repository folders'), bootDir, pcDir, mobileDir: string('Path to mobile host'),
      mergeLocales: boolean('Merge existing zh and en files, default true'), writeDialects: boolean('Include all six dialects, default true'),
      apply: boolean('Opt into writing files'), dryRun: boolean('Force a preview even when apply is set')
    }, ['name']), scaffoldFeature],
  ['check_file', 'Check a single source file with built-in rules and optional local tools.',
    object({ filePath: string('Source file path'), timeoutMs: integer(30000, 'Per-tool timeout in milliseconds'),
      external: boolean('Enable local executables, default true'), doctor: boolean('Run the available ms-ui doctor'),
      lint: boolean('Run local PC linters') }, ['filePath']), a => checkFile(a.filePath, a)],
  ['boot_playbook', 'Plan local PostgreSQL, Redis, Boot, PC and App H5 startup, health, smoke and teardown. Does not execute commands.',
    object({ workspaceRoot: string('Parent of the checkouts or a single checkout, defaults to cwd'), ports, route }),
    a => bootPlaybook(a.workspaceRoot, a.ports, a.route)]
]
export const TOOLS = registrations.map(([name, description, inputSchema]) => ({ name: 'mugsun_' + name, description, inputSchema }))

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// Validate exactly the JSON Schema subset used by the registrations above.
function accepts(schema, value) {
  if (schema.enum) return schema.enum.includes(value)
  switch (schema.type) {
    case 'object':
      return isObject(value) && schema.required.every(key => Object.hasOwn(value, key))
        && Object.keys(value).every(key => Object.hasOwn(schema.properties, key) && accepts(schema.properties[key], value[key]))
    case 'integer': return Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum
    case 'array':
      return Array.isArray(value) && value.length >= schema.minItems && value.every(item => accepts(schema.items, item))
        && (!schema.uniqueItems || new Set(value).size === value.length)
    case 'string': return typeof value === 'string' && value.trim().length >= schema.minLength
      && (!schema.pattern || new RegExp(schema.pattern).test(value))
    default: return typeof value === schema.type
  }
}

const failure = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })

export function handleRequest(request) {
  if (!isObject(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string'
      || (request.id != null && !['number', 'string'].includes(typeof request.id))) {
    return failure(null, -32600, 'Invalid Request')
  }
  if (!Object.hasOwn(request, 'id')) return null
  const { method, id, params = {} } = request
  const reply = result => ({ jsonrpc: '2.0', id, result })
  if (!isObject(params)) return failure(id, -32602, 'Invalid params')
  switch (method) {
    case 'initialize':
      return reply({ protocolVersion: '2024-11-05', capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'mugsun-mcp', version: '3.0.0' } })
    case 'notifications/initialized':
    case 'ping': return reply({})
    case 'tools/list': return reply({ tools: TOOLS })
    case 'tools/call': {
      const index = TOOLS.findIndex(tool => tool.name === params.name)
      const args = params.arguments === undefined ? {} : params.arguments
      if (index < 0 || !accepts(TOOLS[index].inputSchema, args)) return failure(id, -32602, 'Unknown tool or invalid arguments')
      try {
        const data = registrations[index][3](args)
        return reply({ content: [{ type: 'text', text: JSON.stringify(data) }] })
      } catch (error) {
        if (error instanceof TypeError) return failure(id, -32602, error.message)
        return failure(id, -32603, 'Tool execution failed (' + (error.code ?? error.name) + ')')
      }
    }
    default: return failure(id, -32601, 'Method not found')
  }
}

export function startServer(input = process.stdin, output = process.stdout) {
  let pending = Buffer.alloc(0)
  let length = null
  const maxBytes = 16 * 1024 * 1024
  function send(response, framed) {
    if (response === null) return
    const body = JSON.stringify(response)
    output.write(framed ? 'Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body : body + '\n')
  }
  function respond(data, framed) {
    let request
    try {
      request = JSON.parse(data.toString('utf8'))
    } catch {
      send(failure(null, -32700, 'Parse error'), framed)
      return
    }
    send(handleRequest(request), framed)
  }
  function consume(chunk) {
    pending = Buffer.concat([pending, chunk])
    while (pending.length) {
      if (length !== null) {
        if (pending.length < length) return
        respond(pending.subarray(0, length), true)
        pending = pending.subarray(length)
        length = null
        continue
      }
      const newline = pending.indexOf(10)
      if (newline < 0) break
      const line = pending.subarray(0, newline).toString('utf8').trim()
      if (/^content-length:/i.test(line)) {
        const end = pending.subarray(0, 8192).toString('latin1').match(/\r?\n\r?\n/)
        if (!end && pending.length < 8192) return
        const size = Number(line.match(/^content-length:\s*(\d+)$/i)?.[1])
        if (!end || !Number.isSafeInteger(size) || size < 1 || size > maxBytes) {
          pending = Buffer.alloc(0)
          send(failure(null, -32700, 'Invalid frame'), true)
          return
        }
        length = size
        pending = pending.subarray(end.index + end[0].length)
      } else {
        pending = pending.subarray(newline + 1)
        if (line) respond(line, false)
      }
    }
    if (pending.length > maxBytes) {
      pending = Buffer.alloc(0)
      send(failure(null, -32700, 'Request too large'), false)
    }
  }
  input.on('data', consume)
  input.on('end', () => {
    if (length !== null) send(failure(null, -32700, 'Incomplete frame'), true)
    else if (pending.toString('utf8').trim()) respond(pending, false)
  })
  return input
}

function isMain() {
  try {
    return Boolean(process.argv[1]) && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
  } catch {
    return false
  }
}

if (isMain()) startServer()
