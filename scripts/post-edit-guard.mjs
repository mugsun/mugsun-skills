#!/usr/bin/env node
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { checkFile } from '../mcp/checker.mjs'

const supported = new Set(['.vue', '.ts', '.tsx', '.scss', '.css', '.uvue', '.sql', '.java'])
const manifests = ['package.json', 'pom.xml', 'manifest.json', 'plugin.json']
const marker = /\bmugsun\b|\bms-ui\b|<ms-[\w-]+|\buseCrud\b|\bArtTable\b/i

function marked(file) {
  try {
    return lstatSync(file).isFile() && marker.test(readFileSync(file, 'utf8'))
  } catch {
    return false
  }
}

function inProject(file) {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    if (/^mugsun-/i.test(basename(dir)) || manifests.some(name => marked(join(dir, name)))) return true
    if (dirname(dir) === dir || existsSync(join(dir, '.git'))) return marked(file)
  }
}

function fromStdin() {
  if (process.stdin.isTTY) return
  try {
    const event = JSON.parse(readFileSync(0, 'utf8'))
    const file = event.tool_input?.file_path ?? event.tool_input?.path ?? event.file_path
    if (typeof file === 'string' && file.trim()) return resolve(event.cwd ?? '.', file)
  } catch {
    // Incomplete tool events should never interrupt the editor.
  }
}

function main() {
  const { values } = parseArgs({ options: {
    file: { type: 'string' }, strict: { type: 'boolean' }, json: { type: 'boolean' }
  } })
  const path = values.file ?? fromStdin()
  if (!path || !supported.has(extname(path).toLowerCase())) return
  const file = resolve(path)
  try {
    if (!lstatSync(file).isFile() || (!values.file && !inProject(file))) return
  } catch {
    return
  }

  // An edit must never start a project linter or a workspace doctor.
  let result
  try {
    result = checkFile(file, { lint: false, doctor: false })
  } catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  if (!result.violations.length) return
  const context = result.violations.map(v =>
    [file, v.line, v.column].join(':') + ' [' + v.rule + '] ' + v.message + ' | fix: ' + v.fixHint
  ).join('\n')
  console.error(context)
  console.log(JSON.stringify(values.json ? result : {
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context }
  }))
  if (values.strict) process.exitCode = 1
}

main()
