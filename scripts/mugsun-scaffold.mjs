#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { scaffoldFeature } from '../mcp/scaffolder.mjs'
import { listRecipes, getRecipe } from '../mcp/recipes.mjs'

const help = `Usage: node scripts/mugsun-scaffold.mjs --name purchase-order [options]

  --list-recipes              Show the recipe directory
  --recipe ID                 Select a recipe, or inspect it without --name
  --title TEXT --en TEXT      Chinese and English titles
  --domain biz|system         API and menu domain
  --package NAME              Java sub-package under com.mugsun.boot
  --targets boot,pc,mobile    Comma-separated output targets
  --dry-run                   Preview only (default, overrides --apply)
  --apply                     Write selected targets
  --out DIR                   Parent for mugsun-boot, mugsun-pc and mugsun-app
  --boot-dir DIR              Boot checkout (overrides --out for Boot)
  --pc-dir DIR                PC checkout (merges existing zh and en locales)
  --mobile-dir DIR            Mobile checkout
  --json                      Print machine-readable results with file contents
  --help                      Show this help`

function main() {
  const flags = ['help', 'json', 'list-recipes', 'dry-run', 'apply']
  const strings = ['name', 'recipe', 'title', 'en', 'domain', 'package', 'targets', 'out', 'boot-dir', 'pc-dir', 'mobile-dir']
  const { values: args } = parseArgs({ options: Object.fromEntries([
    ...flags.map(name => [name, { type: 'boolean' }]),
    ...strings.map(name => [name, { type: 'string' }])
  ]) })
  if (args.help) return console.log(help)
  if (args['list-recipes']) {
    const recipes = listRecipes()
    return console.log(args.json ? JSON.stringify(recipes) : recipes.map(r => r.id + '  ' + r.enTitle).join('\n'))
  }
  if (args.recipe && !args.name) {
    const recipe = getRecipe(args.recipe)
    if (!recipe) throw new TypeError('Unknown recipe')
    return console.log(JSON.stringify(recipe, null, args.json ? 0 : 2))
  }
  if (!args.name) throw new TypeError('Supply --name or use --help')
  const result = scaffoldFeature({
    name: args.name, title: args.title, enTitle: args.en, recipe: args.recipe, domain: args.domain,
    modulePackage: args.package, targets: args.targets?.split(',').map(s => s.trim()),
    apply: args.apply, dryRun: args['dry-run'], outDir: args.out,
    bootDir: args['boot-dir'], pcDir: args['pc-dir'], mobileDir: args['mobile-dir']
  })
  if (args.json) return console.log(JSON.stringify(result))
  console.log(`${result.dryRun ? 'Dry run' : 'Applied'} ${result.name} (${result.recipe})`)
  for (const file of result.files) console.log(file.action + '  ' + file.path)
  console.log('Review menu, tenant and translation snippets with --json before integrating.')
}

try {
  main()
} catch (error) {
  console.error(error instanceof TypeError ? error.message : 'Scaffold failed (' + (error.code ?? error.name) + ')')
  process.exitCode = 1
}
