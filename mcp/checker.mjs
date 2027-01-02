import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

// Shared with the generator. Include the converter's cross-dialect reserved words.
export const RESERVED = new Set(`size level access release domain type context user order group key value rank system
describe condition uid mode resource comment session select table where from index check
default primary foreign grant option trigger schema window groups rows row virtual
generated lateral recursive lead lag match change separator spatial stored grouping cube
empty member usage sensitive precision interval range explain show sql limit offset read
write desc asc distinct union intersect except having into values update delete insert
create drop alter rename truncate lock unlock audit file initial long maxextents minus
number offline online pctfree prior raw rowid rownum share start successful synonym
sysdate validate varchar varchar2 whenever date time timestamp binary blob clob text int
integer bigint smallint boolean float double decimal numeric char nchar nvarchar
and or not is in as like case when then else end null join on by constraint references
current current_date current_time current_timestamp unique foreign char view procedure function
return returning database schema key keys rowcount column columns left right top first last operator
public password database name_space all any both for if between true false union with`.split(/\s+/))

const blank = text => text.replace(/[^\r\n]/g, ' ')

// Offset-preserving lexical pass. Keep strings for checks on attribute and SQL values.
export function stripComments(text, language = 'js') {
  const pattern = language === 'sql'
    ? /'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/g
    : /<!--[\s\S]*?-->|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/g
  return text.replace(pattern, token => /^['"`]/.test(token) ? token : blank(token))
}

function blocks(text, tag) {
  const pattern = new RegExp('<' + tag + '\\b([^>]*)>([\\s\\S]*?)<\\/' + tag + '\\s*>', 'gi')
  return [...text.matchAll(pattern)].map(([full, attrs, body], index, matches) => ({
    attrs, body, offset: matches[index].index + full.indexOf('>') + 1
  }))
}

function each(text, pattern, visit) {
  for (const match of text.matchAll(pattern)) visit(match.index, match)
}

function destructiveButton(tag, label) {
  const click = tag.match(/\s(?:@|v-on:)click(?:\.[\w-]+)*\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  // Keep the existing label, icon and danger checks separate from JS arguments.
  const attributes = click ? tag.replace(click[0], '') : tag
  if (/\b(?:danger|delete|remove|destroy)\b|删除|移除/i.test(attributes + label)) return true
  if (!click) return false
  const words = (click[1] ?? click[2])
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/_+/g, ' ')
  return /\b(?:delete|remove|destroy|disable|reset password)\b/i.test(words)
}

function checkPc(text, type, report) {
  const style = ['css', 'scss'].includes(type)
  const styles = type === 'vue' ? blocks(text, 'style') : style ? [{ body: text, offset: 0, attrs: '' }] : []
  const scripts = type === 'vue' ? blocks(text, 'script') : style ? [] : [{ body: text, offset: 0 }]
  for (const { body, offset } of [...styles, ...scripts]) {
    each(body, /#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})(?![\w-])/gi, i =>
      report(offset + i, 'no-hex', 'Literal color bypasses the theme', 'Use a semantic var(--el-*) or var(--art-*) token'))
  }
  for (const { body, attrs, offset } of styles) {
    if (!/\bscoped\b/i.test(attrs)) each(body, /:deep\s*\(/g, i =>
      report(offset + i, 'scoped-deep', ':deep needs scoped styles', 'Scope the style block or use a public component prop'))
  }
  for (const { body, offset } of scripts) {
    each(body, /\b['"]?persistKey['"]?\s*:\s*['"`][^'"`\n]*:[^'"`\n]*['"`]/g, i =>
      report(offset + i, 'persist-key', 'Invalid table persistence key', 'Use a stable key such as purchaseOrderTable'))
    each(body, /:\s*any\b/g, i => report(offset + i, 'no-explicit-any', 'Explicit any erases type checks', 'Specify the shape or narrow unknown'))
    each(body, /\bcrypto\s*\.\s*randomUUID\b/g, i =>
      report(offset + i, 'trace-id', 'randomUUID depends on a secure browser context', 'Use newTraceId() from the HTTP traceId helper'))
  }
  each(text, /<el-?dialog\b(?:[^"'>]|"[^"]*"|'[^']*')*>/gi, (i, [tag]) => {
    if (!/(?:v-bind:|:)close-on-click-modal\s*=\s*(["'])\s*false\s*\1/i.test(tag)) {
      report(i, 'dialog-modal', 'Dialog can close on a backdrop click', 'Add :close-on-click-modal="false"')
    }
  })
  each(text, /<el-?button\b(?:[^"'>]|"[^"]*"|'[^']*')*>/gi, (i, [tag]) => {
    if (/\sdata-gate-ignore\s*=\s*(["'])shell\1/i.test(tag)) return
    if (/\sv-perm(?=[\s=.:/>])|\bhasPerm\s*\(/.test(tag)) return
    const label = text.slice(i + tag.length).match(/^([^<]{0,120})/)?.[1]
    if (destructiveButton(tag, label)) {
      report(i, 'destructive-permission', 'Destructive button lacks a permission check', 'Put v-perm on this button')
    }
  })
}

function checkVapor(text, report) {
  const allowed = new Set()
  each(text, /<template\b[^>]*(?:#|v-slot:)(?:overlay|footer)\b[^>]*>([\s\S]*?)<\/template>/gi, (_, [, body]) => {
    each(body, /\bclass\s*=\s*["']([^"']+)["']/g, (_, [, classes]) => classes.split(/\s+/).forEach(c => allowed.add(c)))
  })
  const styles = blocks(text, 'style')
  if (!styles.length && !text.includes('<template')) styles.push({ body: text, offset: 0 })
  each(text, /\bstyle\s*=\s*["']([^"']*)["']/g, (i, [full, body]) =>
    styles.push({ body, offset: i + full.indexOf(body), inline: true }))
  for (const { body, offset, inline } of styles) {
    each(body, /\bcalc\s*\(|display\s*:\s*(?:inline-)?grid\b|position\s*:\s*fixed\b|z-index\s*:\s*-?\d+/gi, (i, [value]) => {
      const prop = value.split(/[\s:(]/)[0].toLowerCase()
      if (prop === 'z-index' && Number(value.split(':')[1]) >= 0 && Number(value.split(':')[1]) <= 9999) return
      if (prop === 'position') {
        const selector = body.slice(0, i).match(/\.([\w-]+)\s*\{[^{}]*$/)?.[1]
        if (allowed.has(selector) || (inline && /(?:#|v-slot:)(?:overlay|footer)\b(?:(?!<\/template>)[\s\S])*$/.test(text.slice(0, offset)))) return
      }
      report(offset + i, 'vapor-' + prop, 'Unsupported Vapor layout declaration',
        prop === 'position' || prop === 'z-index' ? 'Use ms-page #overlay or #footer for stacking' : 'Use flex layout and explicit dimensions')
    })
    each(body, /(?:^|[{}])(\s*)([^{};]+?)\s*(?=\{)/g, (i, [full, , selector]) => {
      if (!/^(?:\.[\w-]+|@(?:keyframes|media)\b.*|from|to|\d+%)$/.test(selector.trim())) {
        report(offset + i + full.indexOf(selector), 'vapor-selector', 'Unsupported Vapor selector', 'Use one flat class per rule')
      }
    })
  }
}

function checkSql(text, file, report) {
  if (!text.replace(/[;\s]/g, '')) report(0, 'empty-sql', 'Empty migration', 'Supply a SQL statement')
  const clean = text.replace(/'(?:''|[^'])*'/g, token => token === "''" ? token : blank(token))
  each(clean, /\bcreate\s+(?:temporary\s+)?table\s+(?:if\s+not\s+exists\s+)?(?:\w+\.)?["`\[]?(\w+)["`\]]?\s*\(([^;]*)\)/gi,
    (i, [statement, table, body]) => {
      if (RESERVED.has(table.toLowerCase())) report(i, 'reserved-table', 'Reserved table name', 'Prefix with the domain')
      const at = i + statement.indexOf('(') + 1
      each(body, /(?:^|,)\s*["`\[]?([a-z_]\w*)["`\]]?\s+([a-z_]\w*)/gi, (j, [full, name, next]) => {
        if (/^(?:constraint|index|like)$/i.test(name) || /^(?:primary|foreign|unique)$/i.test(name) && /^key$/i.test(next)) return
        if (RESERVED.has(name.toLowerCase())) report(at + j + full.indexOf(name), 'reserved-column',
          'Reserved SQL column name', 'Use a descriptive compound name such as item_' + name.toLowerCase())
      })
    })
  each(clean, /\bdefault\s*''\s*not\s+null\b|\bnot\s+null\s+default\s*''/gi, i =>
    report(i, 'oracle-empty-default', 'Oracle treats an empty default as NULL', 'Remove the empty default or allow NULL'))
  each(clean, /\bcreate\s+unique\s+index\b[^;]*?\bon\s+[\w."`\[\]]+\s*\(([^;]+)\)([^;]*)/gi, (i, [, keys, tail]) => {
    const partial = /\bwhere\s+\(?\s*is_deleted\s*=\s*0\b/i.test(tail)
    const guarded = keys.split(',').every(key => /\bcase\s+when\s+is_deleted\s*=\s*0\s+then\s+\w+\s+end\b/i.test(key))
    if (!(guarded || partial && !/migration-(?:mysql|oracle|dm|og)\b/i.test(file))) {
      report(i, 'live-unique-index', 'Unique index may block reuse after soft deletion',
        'Use WHERE is_deleted = 0 on PG and SQL Server, or guard every key with CASE WHEN')
    }
  })
}

function scope(text, start) {
  let depth = 1
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    if (text[i] === '}' && --depth === 0) return text.slice(start, i)
  }
  return text.slice(start)
}

function checkJava(text, report) {
  // One pass keeps comment markers inside strings and Java text blocks inert.
  const code = text.replace(
    /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"""(?:\\[\s\S]|(?!""")[^\\])*(?:"""|$)|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'/g,
    blank
  )
  if (/@(?:Rest)?Controller\b|\bclass\s+\w*Controller\b/.test(code)) {
    each(code, /\bimport\s+[^;]*\.mapper\./g, i => report(i, 'controller-mapper', 'Controller depends directly on a mapper', 'Inject one concrete service'))
  }
  each(code, /@Table\b[^{}]*?\bclass\s+\w+([^{]*)\{/g, (i, [, declaration]) => {
    if (!/\bextends\s+(?:\w+\.)*BaseEntity\b/.test(declaration)) report(i, 'base-entity', 'Table entity lacks BaseEntity', 'Extend com.mugsun.core.mybatis.base.BaseEntity')
  })
  if (/@(?:Service|Component|Repository|Configuration|(?:Rest)?Controller)\b/.test(code)) {
    each(code, /\bclass\s+(\w+)[^{]*\{/g, (i, [head, name]) => {
      const body = scope(code, i + head.length)
      const constructors = [...body.matchAll(new RegExp('(?:^|[;{}])\\s*((?:@\\w+(?:\\([^)]*\\))?\\s*)*)(?:(?:public|protected|private)\\s+)?' + name + '\\s*\\(', 'g'))]
      if (constructors.length > 1 && !constructors.some(m => m[1].includes('@Autowired'))) {
        report(i, 'bean-constructor', 'Ambiguous Spring constructors', 'Keep a single constructor or annotate one with @Autowired')
      }
    })
  }
  each(code, /@Transactional\b[^{;]*\{/g, (i, [head]) => {
    const start = i + head.length
    each(scope(code, start), /\b\w*(?:oss|http|restTemplate|webClient|restClient|feign|minio|storageClient|s3Client)\w*\s*\./gi, j =>
      report(start + j, 'transaction-io', 'Remote I/O inside transaction', 'Move this call outside the transaction'))
  })
  if (/@RestController\b/.test(code)) {
    each(code, /@(?:Get|Post|Put|Delete|Patch|Request)Mapping\b[^{};]*\{/g, (i, [head]) => {
      const prefix = code.slice(0, i).split(/[;{}]/).at(-1)
      if (!/\bclass\b/.test(head) && !/@Sa(?:CheckPermission|Ignore|CheckLogin)\b/.test(prefix + head)) {
        report(i, 'endpoint-auth', 'Endpoint has no explicit access annotation', 'Declare @SaCheckPermission or explicit access policy', 'warning')
      }
    })
  }
}

function ancestor(file, predicate) {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    if (predicate(dir)) return dir
    if (dirname(dir) === dir || existsSync(join(dir, '.git'))) return null
  }
}

const converter = fileURLToPath(new URL('../skills/mugsun-db/scripts/convert-new.py', import.meta.url))
// When external checks are enabled, only a missing interpreter warrants
// falling back to the reduced JS rules. Surface converter errors as failures.
function sqlResult(file, timeout) {
  const result = spawnSync('python3', ['-IB', converter, '--check-file', file, '--dialect', 'auto', '--json'], {
    encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 2 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']
  })
  if (result.error?.code === 'ENOENT') return null
  if (!result.error && [0, 1].includes(result.status)) {
    try {
      const data = JSON.parse(result.stdout)
      if (Array.isArray(data.violations) && data.ok === (result.status === 0)
          && data.ok === !data.violations.length) return data
    } catch { /* Report malformed output as an execution error below. */ }
  }
  return { ok: false, violations: [{ line: 1, column: 1, rule: 'convert-new/execution', severity: 'error',
    message: result.error?.code === 'ETIMEDOUT' ? 'SQL checker timed out' : 'SQL checker failed',
    fixHint: 'Run convert-new.py --check-file on this file and check its UTF-8 encoding' }] }
}

function external(file, type, options, engines, violations) {
  function run(engine, cwd, command, args) {
    const linter = engine === 'eslint' || engine === 'stylelint'
    const timeout = Math.min(30000, Math.max(10, options.timeoutMs || (linter ? 12000 : 5000)))
    const result = spawnSync(command, args, {
      cwd, timeout, killSignal: 'SIGKILL', encoding: 'utf8', maxBuffer: 2 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const fallback = () => {
      const reason = result.error?.code === 'ETIMEDOUT' ? 'timed out' : 'returned no usable diagnostics'
      violations.push({ line: 1, column: 1, rule: engine + '/execution', severity: linter ? 'warning' : 'error',
        message: engine + ' ' + reason + '. Built-in checks still ran.',
        fixHint: 'Check the local ' + engine + ' configuration and rerun it on this file' })
    }
    if (result.error) return fallback()
    const before = violations.length
    const position = n => Number.isInteger(Number(n)) && Number(n) > 0 ? Number(n) : 1
    const add = issue => {
      if (!issue || typeof issue !== 'object' || !(issue.message || issue.text)) return
      const severity = issue.severity === 'warning' || issue.severity === 1 ? 'warning' : 'error'
      violations.push({ line: position(issue.line ?? issue.lineNumber), column: position(issue.column),
        rule: engine + '/' + (issue.ruleId || issue.rule || issue.code || 'diagnostic'), severity,
        message: issue.message ?? issue.text ?? 'Invalid source',
        fixHint: issue.fixHint || issue.suggestions?.[0]?.desc || (issue.fix ? 'Review the suggested --fix change'
          : 'Check the ' + engine + ' rule documentation and adjust this line') })
    }
    let parsed = false
    for (const output of [result.stdout, result.stderr]) {
      if (!output.trim()) continue
      try {
        const data = JSON.parse(output)
        for (const entry of Array.isArray(data) ? data : [data]) {
          if (!entry || typeof entry !== 'object') continue
          const diagnostics = entry.messages ?? entry.warnings ?? entry.violations ?? entry.issues
          if (Array.isArray(diagnostics)) {
            diagnostics.forEach(add)
            if (diagnostics.length === 0 && !entry.errored && !entry.errorCount) parsed = true
          } else if (!linter || entry.rule || entry.ruleId) add(entry)
        }
        if (parsed || violations.length > before) break
      } catch {
        if (linter) continue
        for (const line of output.split(/\r?\n/)) {
          const match = line.match(/:(\d+)(?::(\d+))?\s*:?\s+(.+)/)
          if (match) add({ line: +match[1], column: +match[2], message: match[3] })
        }
      }
    }
    if (before === violations.length && (result.status !== 0 || (linter && !parsed))) return fallback()
    engines.push(engine)
  }
  if (type === 'uvue' && options.doctor !== false && options.useDoctor !== false) {
    const path = 'uni_modules/ms-ui/scripts/ms-ui-doctor.mjs'
    const root = ancestor(file, dir => existsSync(join(dir, path)))
    if (root) run('ms-ui-doctor', root, process.execPath, [join(root, path), file])
  } else if (['vue', 'ts', 'tsx', 'css', 'scss'].includes(type) && options.lint !== false) {
    // A workspace may install one linter in a package and hoist the other.
    const isFile = path => statSync(path, { throwIfNoEntry: false })?.isFile()
    for (const [engine, flag, types] of [['eslint', '--format', ['ts', 'tsx', 'vue']],
      ['stylelint', '--formatter', ['scss', 'css', 'vue']]]) {
      if (!types.includes(type)) continue
      const bin = join('node_modules/.bin', engine)
      const root = ancestor(file, dir => isFile(join(dir, 'package.json')) && isFile(join(dir, bin)))
      if (root) run(engine, root, join(root, bin), [flag, 'json', file])
    }
  }
}

export function checkFile(filePath, options = {}) {
  const start = performance.now()
  const file = resolve(filePath)
  const fileType = extname(file).slice(1).toLowerCase()
  const useExternal = options.external !== false && !options.builtInOnly
  const engines = ['builtin']
  const violations = []
  const stat = statSync(file)
  if (!stat.isFile()) throw new TypeError('Expected a single file')
  if (useExternal && fileType === 'sql') {
    const data = sqlResult(file, Math.min(30000, Math.max(10, options.timeoutMs || 5000)))
    if (data) return { ...data, file, fileType, engine: 'convert-new', durationMs: Math.round(performance.now() - start) }
  }
  const source = readFileSync(file, 'utf8')
  const text = fileType === 'java' ? source : stripComments(source, fileType)
  const report = (index, rule, message, fixHint, severity = 'error') => {
    const prefix = source.slice(0, index)
    violations.push({ line: prefix.split('\n').length, column: index - prefix.lastIndexOf('\n'), rule, severity, message, fixHint })
  }
  if (fileType === 'sql') checkSql(text, file, report)
  if (fileType === 'java') checkJava(text, report)
  if (fileType === 'uvue') checkVapor(text, report)
  if (['vue', 'ts', 'tsx', 'scss', 'css'].includes(fileType)) checkPc(text, fileType, report)
  if (useExternal) external(file, fileType, options, engines, violations)
  violations.sort((a, b) => a.line - b.line || a.column - b.column)
  return { ok: !violations.some(item => item.severity === 'error'), file, fileType,
    engine: engines.join('+'), durationMs: Math.round(performance.now() - start), violations }
}
