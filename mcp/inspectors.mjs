import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { stripComments } from './checker.mjs'

const repositories = ['boot', 'cloud', 'core', 'pc', 'app', 'uniappx-ui', 'uniappx-sdk',
  'track', 'docs', 'skills'].map(name => 'mugsun-' + name)
export const isCheckout = dir => repositories.includes(basename(dir))

function optional(read, fallback) {
  try {
    return read()
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return fallback
    throw error
  }
}
const read = path => optional(() => readFileSync(path, 'utf8'), '')
const json = path => JSON.parse(read(path).replace(/^\uFEFF/, '') || '{}')
const entries = dir => optional(() => readdirSync(dir, { withFileTypes: true }), [])
  .sort((a, b) => a.name.localeCompare(b.name))
const files = dir => entries(dir).filter(entry => entry.isFile()).map(entry => entry.name)
const limitOf = options => Math.min(200, Math.max(1, Math.trunc(options.limit) || 20))
const matches = query => name => name.toLowerCase().includes((query ?? '').toLowerCase())
const sample = (values, query, limit) => {
  const hits = [...values].sort().filter(matches(query))
  return { total: values.size, matched: hits.length, items: hits.slice(0, limit) }
}

function projectVersion(dir, pkg) {
  const pom = read(join(dir, 'pom.xml')).replace(/<!--[\s\S]*?-->/g, '')
  const parent = pom.match(/<parent>[\s\S]*?<\/parent>/)?.[0] ?? ''
  const project = pom.replace(parent, '').split(/<(?:dependencies|dependencyManagement|build|plugins|profiles)>/)[0]
  const version = text => text.match(/<version>\s*([^<\s]+)\s*<\/version>/)?.[1]
  const value = version(project) || version(parent) || pkg.version || json(join(dir, 'plugin.json')).version
    || json(join(dir, 'uni_modules/ms-ui/package.json')).version || null
  if (value === '${revision}') return pom.match(/<revision>([^<]+)<\/revision>/)?.[1] ?? value
  return value
}

function describeRepo(dir) {
  const pkg = json(join(dir, 'package.json'))
  const scripts = [
    ...Object.keys(pkg.scripts ?? {}).map(key => 'pnpm run ' + key),
    ...files(join(dir, 'scripts')).map(name => 'scripts/' + name),
    ...files(join(dir, 'scripts/gate')).map(name => 'scripts/gate/' + name)
  ]
  if (read(join(dir, 'pom.xml'))) scripts.push('mvn test', 'mvn verify')
  for (const path of ['uni_modules/ms-ui/scripts/ms-ui-doctor.mjs', 'skills/mugsun-db/scripts/convert-new.py',
    'mcp/mugsun-mcp-server.mjs', 'tests/mcp.test.mjs']) {
    if (statSync(join(dir, path), { throwIfNoEntry: false })?.isFile()) scripts.push(path)
  }
  return {
    name: basename(dir), path: dir, version: projectVersion(dir, pkg),
    generators: scripts.filter(s => /gen(?:erate)?\b|scaffold|convert|codegen|mcp-server|new[-:]/i.test(s)),
    gates: scripts.filter(s => /gate|lint|check|type-?check|test|doctor|audit|verify|validate|guard|build|convert-new/i.test(s))
  }
}

export function inspectWorkspace(workspaceRoot = '.') {
  const root = resolve(workspaceRoot)
  // A single checkout never requires walking outside the supplied root.
  const dirs = isCheckout(root) ? [root] : entries(root)
    .filter(entry => entry.isDirectory() && repositories.includes(entry.name))
    .map(entry => join(root, entry.name))
  return { root, repos: dirs.filter(dir => statSync(dir, { throwIfNoEntry: false })?.isDirectory()).map(describeRepo) }
}

export const MIGRATION_DIALECTS = ['', 'mysql', 'dm', 'og', 'oracle', 'sqlserver']
export const MIGRATION_FOLDERS = [
  ...MIGRATION_DIALECTS.map(dialect => 'resources/db/migration' + (dialect ? '-' + dialect : '')),
  'java/db/migration'
]

// Match convert-new.py's parse_version: 042.0_00 and 42 share one slot.
export function parseMigration(file, prefix) {
  const match = file.match(/^([VT])(\d+(?:[._]\d+)*)__(.+)\.(?:sql|java)$/i)
  if (!match || match[1].toUpperCase() !== prefix) return null
  const version = match[2].split(/[._]/).map(Number)
  while (version.length > 1 && version.at(-1) === 0) version.pop()
  return { version, description: match[3] }
}

function maxMigration(dirs, prefix) {
  let max = [0]
  for (const dir of dirs) {
    for (const file of files(dir)) {
      const migration = parseMigration(file, prefix)
      if (!migration) continue
      const { version } = migration
      const i = version.findIndex((part, index) => part !== (max[index] ?? 0))
      if (i >= 0 && version[i] > (max[i] ?? 0)) max = version
    }
  }
  return max
}

function gatedModules(text) {
  const map = new Map()
  const pattern = /\bGATED\s*\.\s*put\s*\(\s*"([^"]+)"\s*,\s*Set\s*\.\s*of\s*\(([\s\S]*?)\)\s*\)/g
  for (const [, path, values] of stripComments(text).matchAll(pattern)) {
    map.set(path, [...values.matchAll(/"([^"]+)"/g)].map(match => match[1]))
  }
  return Object.fromEntries(map)
}

// Ignore quoted SQL text, including commas and apparent tuples in menu labels.
function menuIds(sql) {
  const code = stripComments(sql, 'sql').replace(/'(?:''|[^'])*'/g, literal =>
    /^'\d+'$/.test(literal) ? literal.slice(1, -1) : "''").replace(/["`\[\]]/g, '')
  const insert = /\binsert\s+into\s+(?:\w+\.)?sys_menu\b\s*(?:\(([^()]*)\))?\s*values\s*([^;]+)/gi
  const ids = []
  for (const [, names, values] of code.matchAll(insert)) {
    const index = names ? names.toLowerCase().split(',').map(s => s.trim()).indexOf('id') : 0
    if (index < 0) continue
    let depth = 0
    let start = 0
    let column = 0
    for (let i = 0; i < values.length; i++) {
      const char = values[i]
      if (char === '(' && ++depth === 1) {
        start = i + 1
        column = 0
      } else if ((char === ')' && --depth === 0) || (char === ',' && depth === 1)) {
        const value = values.slice(start, i).trim()
        if (column++ === index && /^\d+$/.test(value)) ids.push(BigInt(value))
        start = i + 1
      }
    }
  }
  return ids
}

function menuSummary(dir, limit) {
  const ids = new Set()
  for (const file of files(dir).filter(name => /^V\d+.*\.sql$/i.test(name))) {
    for (const id of menuIds(read(join(dir, file)))) ids.add(id)
  }
  const sorted = [...ids].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
  const ranges = []
  const numeric = id => id == null ? null : id > Number.MAX_SAFE_INTEGER ? String(id) : Number(id)
  let previous
  for (const id of sorted) {
    if (previous == null || id !== previous + 1n) {
      if (ranges.length === limit) break
      ranges.push({ start: numeric(id), end: numeric(id) })
    } else ranges.at(-1).end = numeric(id)
    previous = id
  }
  return { count: sorted.length, minId: numeric(sorted[0]), maxId: numeric(sorted.at(-1)),
    suggestedNextId: numeric((sorted.at(-1) ?? 0n) + 1n), ranges }
}

export function inspectBootContracts(bootDir, options = {}) {
  const root = resolve(bootDir)
  const main = join(root, 'mugsun-boot-core/src/main')
  const sql = join(main, 'resources/db/migration')
  const latestV = maxMigration(MIGRATION_FOLDERS.map(folder => join(main, folder)), 'V')
  const trackFolders = ['resources/db/track/migration', 'resources/db/track/migration-mysql', 'java/db/track/migration']
  const trackRoots = [join(root, 'mugsun-boot-track/src/main'), main]
  const latestT = maxMigration(trackRoots.flatMap(dir => trackFolders.map(folder => join(dir, folder))), 'T')
  const [maxV] = latestV
  const [maxT] = latestT
  const flyway = { maxV, nextVersion: maxV + 1, maxT, nextTrackVersion: maxT + 1 }
  if (latestV.length > 1) flyway.maxVersion = latestV.join('_')
  if (latestT.length > 1) flyway.maxTrackVersion = latestT.join('_')
  const tenant = read(join(main, 'java/com/mugsun/boot/tenant/TenantPackageModules.java'))
  const properties = read(join(main, 'resources/i18n/mugsun-boot_en.properties'))
  const keys = new Set()
  for (const line of properties.replace(/\\\r?\n\s*/g, '').split(/\r?\n/)) {
    const key = line.trimStart().match(/^(?![#!])((?:\\.|[^\s:=\\])+)/)?.[1]
    if (key) keys.add(key)
  }
  const limit = limitOf(options)
  const { items, ...counts } = sample(keys, options.query, limit)
  return { bootDir: root, flyway,
    tenantPackageModules: gatedModules(tenant), sysMenu: menuSummary(sql, limit), i18n: { ...counts, keys: items } }
}

function iconNames(data, extra) {
  const icons = new Set()
  function collect(collection, prefix = '') {
    if (Array.isArray(collection)) {
      for (const item of collection) collect(item, prefix)
    } else if (typeof collection === 'string') {
      if (/^[\w-]+:[\w-]+$/.test(collection)) icons.add(collection)
      else if (prefix && /^[\w-]+$/.test(collection)) icons.add(prefix + ':' + collection)
    } else if (collection && typeof collection === 'object') {
      if (collection.icons) {
        collect(collection.icons, collection.prefix || prefix)
        if (collection.aliases) collect(collection.aliases, collection.prefix || prefix)
      } else {
        for (const [key, value] of Object.entries(collection)) {
          if (key.includes(':')) icons.add(key)
          else if (prefix) icons.add(prefix + ':' + key)
          else collect(value, key === 'collections' ? '' : key)
        }
      }
    }
  }
  collect(data)
  for (const line of extra.split(/\r?\n/)) {
    for (const match of line.split(/#|\/\//)[0].matchAll(/[\w-]+:[\w-]+/g)) icons.add(match[0])
  }
  return icons
}

export function inspectPcCatalog(pcDir, options = {}) {
  const root = resolve(pcDir)
  const src = join(root, 'src')
  const limit = limitOf(options)
  const icons = iconNames(json(join(src, 'assets/icons/offline-icons.json')), read(join(root, 'scripts/offline-icons.extra.txt')))
  const styles = join(src, 'assets/styles/core')
  const tokens = { el: new Set(), art: new Set() }
  for (const name of files(styles).filter(name => name.endsWith('.scss'))) {
    const css = stripComments(read(join(styles, name)))
    for (const [token, prefix] of css.matchAll(/--(el|art)-[\w-]+/g)) tokens[prefix].add(token)
  }
  const api = entries(join(src, 'api')).filter(e => e.isDirectory() || e.isFile()).map(e => e.name)
  const namespaces = lang => Object.keys(json(join(src, 'locales/langs', lang + '.json'))).sort()
  const zh = namespaces('zh')
  const en = namespaces('en')
  const onlyZh = zh.filter(key => !en.includes(key))
  const onlyEn = en.filter(key => !zh.includes(key))
  return { pcDir: root, icons: sample(icons, options.iconQuery, limit),
    tokens: Object.fromEntries(Object.entries(tokens).map(([prefix, values]) =>
      [prefix, sample(values, options.tokenQuery, limit)])),
    apiModules: api, locales: { zh, en, onlyZh, onlyEn },
    warnings: onlyZh.length || onlyEn.length ? ['Top-level locale namespace drift between zh and en'] : [] }
}

function records(value) {
  if (Array.isArray(value)) return value.map(item => typeof item === 'string' ? { name: item } : item)
  return Object.entries(value ?? {}).map(([name, info]) =>
    typeof info === 'object' ? { name, ...info } : { name, description: info })
}

function union(...groups) {
  // Keep source-specific metadata even if both sources describe the same member.
  const result = []
  const seen = new Set()
  for (let group of groups) {
    if (!group) continue
    if (typeof group === 'string') group = [group]
    for (const item of Array.isArray(group) ? group : records(group)) {
      const key = JSON.stringify(item)
      if (!seen.has(key)) result.push(item)
      seen.add(key)
    }
  }
  return result
}

function childrenOf(item) {
  const names = new Set()
  for (const entry of union(item.mpUsingComponents, item.registryDependencies, item.files)) {
    const path = typeof entry === 'string' ? entry : entry.name ?? entry.path ?? entry.target ?? ''
    for (const [name] of path.matchAll(/\bms-[\w-]+/g)) {
      if (name !== item.name && name !== item.module && name !== 'ms-ui') names.add(name)
    }
  }
  return [...names]
}

function candidates(index, query) {
  const normalized = name => name.toLowerCase().replace(/^ms-/, '').replace(/[-_\s]/g, '')
  const needle = normalized(query)
  const found = new Map()
  function visit(item, key) {
    if (!item) return
    const name = key?.startsWith('ms-') ? key : typeof item === 'string' ? item : item.name ?? item.tag ?? item.tagName ?? item.component
    if (typeof name === 'string' && /^ms-[\w-]+$/.test(name)) {
      const description = item.description ?? item.summary ?? item.title ?? ''
      const text = normalized(name)
      let position = 0
      for (const c of text) if (c === needle[position]) position++
      const rank = name === query ? 0 : text === needle ? 1 : text.includes(needle) ? 2
        : matches(query)(String(description) + ' ' + (item.keywords ?? '')) ? 3 : position === needle.length ? 4 : 5
      if (rank < 5) found.set(name, { name, description, rank })
    }
    if (typeof item === 'object') {
      for (const [child, value] of Object.entries(item)) {
        if (typeof value === 'object' || Array.isArray(item) || child.startsWith('ms-')) visit(value, child)
      }
    }
  }
  visit(index)
  return [...found.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
}

export function inspectUiComponent(uiDir, query, options = {}) {
  const dir = basename(uiDir) === 'ms-ui' ? resolve(uiDir) : resolve(uiDir, 'uni_modules/ms-ui')
  const term = query.trim().toLowerCase()
  const index = json(join(dir, 'llms-index.json'))
  let matches = candidates(index, term)
  const result = () => ({ exact: false, query, candidates: matches.slice(0, limitOf(options))
    .map(({ name, description }) => ({ name, description })) })
  if (matches.length && matches[0].rank > 0) return result()

  const elements = records(json(join(dir, 'web-types.json')).contributions?.html?.elements)
  const items = records(json(join(dir, 'registry.json')).items)
  const element = elements.find(e => e.name === term)
  const item = items.find(entry => entry.name === term)
  if (!element && !item) {
    if (!matches.length) matches = candidates([...elements, ...items], term)
    return result()
  }
  const byName = new Map(items.map(entry => [entry.name, entry]))
  const visited = new Set([term])
  function visit(child) {
    if (visited.has(child)) return
    visited.add(child)
    if (byName.has(child)) childrenOf(byName.get(child)).forEach(visit)
  }
  const files = union(item?.files, element?.files)
  const registryDependencies = union(item?.registryDependencies, element?.registryDependencies)
  const module = item?.module ?? item?.package ?? element?.module ?? 'ms-ui'
  childrenOf({ name: term, module, files, registryDependencies,
    mpUsingComponents: union(item?.mpUsingComponents, element?.mpUsingComponents) }).forEach(visit)
  visited.delete(term)
  const attributes = union(element?.attributes, item?.attributes)
  return { exact: true, name: term, description: element?.description ?? item?.description, module,
    attributes, props: union(attributes, element?.props, item?.props),
    events: union(element?.js?.events, element?.events, item?.events, item?.js?.events),
    slots: union(element?.slots, item?.slots), expose: union(item?.expose, element?.expose, element?.js?.methods),
    files, registryDependencies, mpUsingComponents: [...visited] }
}
