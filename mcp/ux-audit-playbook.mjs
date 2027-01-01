import { lstatSync } from 'node:fs'
import { basename, join, resolve, sep } from 'node:path'
import { defaultPorts } from './boot-playbook.mjs'
import { isCheckout } from './inspectors.mjs'
import { accepts, choice, integer, object, string } from './input-schema.mjs'
import { defaultVisualRoute, pcVisualArgs, visualRoutePattern } from './recipes.mjs'

const viewport = object({
  width: integer(16384, 'Viewport width in CSS pixels'),
  height: integer(16384, 'Viewport height in CSS pixels')
}, ['width', 'height'])
export const uxAuditInputSchema = object({
  workspaceRoot: string('Workspace or single checkout without parent segments, defaults to cwd'),
  target: { ...choice(['all', 'pc', 'app']), default: 'all' },
  routes: { type: 'array', minItems: 1, uniqueItems: true,
    items: { ...string('Literal page path for each selected target'), pattern: visualRoutePattern.source },
    description: 'Changed routes. Call separately for different PC and App paths. Defaults are purchase-order examples.' },
  viewports: { type: 'array', minItems: 1, uniqueItems: true, items: viewport,
    description: 'Override sizes for each selected target. Defaults to PC 1440x900 and App 390x844, 354x760.' }
})

const defaults = {
  pc: { route: defaultVisualRoute, viewports: [{ width: 1440, height: 900 }] },
  app: { route: '/pages/purchase-order/index', viewports: [{ width: 390, height: 844 }, { width: 354, height: 760 }] }
}

const step = (action, instruction, expect) => ({ action, instruction, expect })

function journey(target) {
  const pc = target === 'pc'
  const open = pc
    ? 'Open the route from the admin menu in a real browser. Tab through controls using the keyboard.'
    : 'Open the route through H5 navigation and on iOS and Android simulators or devices.'
  return [
    step('open', open, 'A stable loading skeleton resolves to the named page. The primary action is obvious and reachable.'),
    step('tabs', 'Switch tabs and return to the first.', 'Selection, title, counts and content agree.'),
    step('search', 'Search for a known item, then a missing one and clear.',
      'The match appears, the empty state offers a way out and clearing restores results.'),
    step('filter', 'Combine two filters, reset and open the editor.',
      'Only matching records appear. Reset restores the list and the editor identifies the task.'),
    step('empty-submit', 'Submit with required fields empty.',
      'The first missing field receives focus and a local explanation. No write occurs.'),
    step('invalid-submit', 'Enter an invalid value alongside valid fields and submit.',
      'The invalid value is identified, valid input survives and no write occurs.'),
    step('offline', 'Correct all fields to make a valid draft. Disconnect the test client, attempt save and reconnect.',
      'An offline message preserves the valid draft. Check whether the write was queued or committed before retrying.'),
    step('retry', 'Simulate one failed read, then retry after restoring the response.',
      'The error has a localized recovery action. Retry succeeds without losing input.'),
    step('save', 'Save once if no write is pending or committed. Wait for confirmation, reload and reopen the record.',
      'Exactly one record persists with the expected values and status.'),
    step('theme', 'Toggle light and dark, then switch back.', 'All surfaces update with readable labels and focus.'),
    step('locale', 'Switch zh to en and back with long labels.',
      'All titles, hints, dates, errors and actions follow the selected language without clipping.'),
    step('brand', 'Switch between installed brands and restore the original.',
      'Icons, accents, selected states and contrast update together without stale colors.'),
    step('scroll-bottom', 'Scroll to the bottom, check the last control and open the last record.', pc
      ? 'The last row is usable. Wide table scrolling stays inside the table.'
      : 'The last action stays above the keyboard, tab bar and home indicator.'),
    step('back', pc ? 'Close the editor and use browser Back.' : 'Use the back gesture and system Back where supported.',
      'One action returns one level and restores focus, filters and scroll position.'),
    step('friction', 'Repeat the main task from the entry point and count interactions.',
      'No ambiguous next action, dead end, redundant tap, repeated entry or unexplained wait remains.')
  ]
}

const pixelGeometryThresholds = {
  horizontalOverflow: 0,
  minTapTargetPx: { mobile: 44, desktop: 36 },
  minContrastBody: 4.5,
  minContrastLarge: 3.0,
  maxDarkWhiteLeaks: 0,
  maxClippedText: 0,
  maxBrokenImages: 0,
  maxConsoleErrors: 0,
  rawCopyLeakPatterns: [
    /\b(?:undefined|null|NaN|TODO|FIXME|TypeError|ReferenceError|SyntaxError|Network Error|Internal Server Error|Request failed with status code)\b/,
    /\[object Object\]|\{\{[^{}]+\}\}|\$\{[^{}]+\}/,
    /\b(?:pages|common|errors?|validation|routes?|messages?|buttons?|i18n)\.[\w.-]+/,
    /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b|\b[a-z]+(?:_[a-z0-9]+)+\b/
  ].map(pattern => pattern.source)
}

const rule = (id, check) => ({ id, check })
const nativeFeelRubric = [
  rule('safe-area', 'Apply each safe-area inset once. No title, footer or last row overlaps a cutout, status bar or home indicator.'),
  rule('targets', 'Measure the active hit box on both axes. Meet the Apple HIG 44pt minimum on iOS and at least 44 logical pixels on mobile without overlapping neighbors.'),
  rule('feedback', 'A press-scale response starts on touch and resets on lift or cancel. Verify one haptic on supported hardware for a committed action and honor reduced motion.'),
  rule('icons', 'Use the same colored squircle mask, optical size, stroke and center for peer icons. No mismatched glyphs or emoji substitutes.'),
  rule('surfaces', 'Dark-mode elevation separates base, card and sheet with semantic surfaces. No unintended white patches, inverted icons or unreadable separators.'),
  rule('typography', 'At 354px with large text in zh and en, allow no orphan wrap, ellipsis hiding actions, clipped descenders or split numbers and units.'),
  rule('web-artifacts', 'No web artifacts on App controls. Check tap-highlight, unintended user-select, persistent scrollbar and overscroll bleed. Preserve selection in editable text and native scrolling.'),
  rule('copy', 'Show zero raw English developer strings, field IDs, untranslated keys or stack traces. Read every label, validation message and toast in context in both languages.'),
  rule('alignment', 'Use flat single-class uni-app x Vapor styles and ms-ui spacing tokens. Compare baselines, leading edges, radii and separators pixel by pixel across sibling rows.'),
  rule('keyboard', 'With the keyboard open, expose the focused field, error and primary action. Dismissing it restores layout without a second bottom gap.'),
  rule('navigation', 'Compare the title, back affordance, sheet dismissal and tab history with native iOS and Android screens. Back restores the prior position in one step.'),
  rule('motion', 'Scroll long lists and interrupt transitions on device. No blank frames, stuck pressed states, layout jumps or lost gestures during loading and retry.')
]

// Resolve only the selected checkout or its immediate, unlinked product directories.
function checkout(root, target) {
  const name = 'mugsun-' + target
  const single = isCheckout(root)
  if (single && basename(root) !== name) return null
  const dir = single ? root : join(root, name)
  return lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() ? dir : null
}

const execution = [
  'Plan only. Resolve blockers, confirm local services and verify each package script exists before running it. Use disposable records and restore settings after each journey.',
  'Follow each ordered journey on each route for its target. Map controls by visible role and label. Also exercise the feature-specific happy path and denied actions.',
  'Run commandLine once in cwd, or use command with args appended once. Substitute the active Boot playbook PC base URL for custom ports. The App verifier runs once per build.',
  'For each captureMatrix entry, capture all states on every route of that target. Record route, state, brand, theme, locale, dimensions and PNG path. Include brand changes and any extra screenshots.',
  'Measure page scrollWidth minus clientWidth, both hit-box axes and rendered contrast. Count clipping, broken images, console errors and unintended white surfaces in dark mode. Test visible copy against each Unicode regex source and review matches in context.',
  'Open every PNG at actual size, zoom into defects and apply all relevant rubric checks. Confirm motion, back gestures and haptics on supported native devices. H5 alone cannot certify native behavior.',
  'Log the actual measurement or observation, expected result, evidence path and status for each check. Fix defects at the source, rebuild, repeat journeys and commands, recapture and reinspect. Require zero defects and complete evidence. A missing or failed check is never a pass.'
]

// Sort only for allocation. A doubled dash is reserved for collisions, even
// when two routes differ just by case on a case-insensitive filesystem.
function visualOutputs(routes) {
  const counts = new Map()
  const outputs = new Map()
  for (const route of routes.toSorted()) {
    const slug = route.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '') || 'root'
    const ordinal = (counts.get(slug) ?? 0) + 1
    counts.set(slug, ordinal)
    outputs.set(route, 'test-results/visual/' + slug + (ordinal === 1 ? '' : '--' + ordinal))
  }
  return outputs
}

// Only literal, validated routes enter commandLine. Keep cwd outside the command.
function verifier(target, cwd, command, args = []) {
  return { target, cwd, command, args, commandLine: [command, ...args].join(' ') }
}

// Keep routes and states as independent axes so the plan stays small for many pages.
export function uxAuditPlaybook(options = {}) {
  if (!accepts(uxAuditInputSchema, options)) throw new TypeError('Invalid UX audit arguments')
  const { workspaceRoot = '.', target = 'all', routes, viewports } = options
  // Check before resolve() can remove parent segments.
  if (workspaceRoot.split(/[\\/]/).includes('..') || /[\x00-\x1f\x7f]/.test(workspaceRoot)) {
    throw new TypeError('Invalid workspace path')
  }
  const root = resolve(workspaceRoot)
  if (root.split(sep).some(part => /^(?:node_modules$|secrets$|\.env)/i.test(part))
      || lstatSync(root, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new TypeError('Expected a workspace or product checkout')
  }

  const selected = target === 'all' ? ['pc', 'app'] : [target]
  const pages = {}
  const realUserWalkthrough = {}
  const captureMatrix = []
  const commands = []
  const blockers = []
  for (const client of selected) {
    const cwd = checkout(root, client)
    if (!cwd) blockers.push('Select a workspace containing mugsun-' + client)
    pages[client] = routes ? [...routes] : [defaults[client].route]
    realUserWalkthrough[client] = journey(client)
    for (const { width, height } of viewports ?? defaults[client].viewports) {
      for (const theme of ['light', 'dark']) {
        for (const locale of ['zh', 'en']) captureMatrix.push({ target: client, width, height, theme, locale })
      }
    }
    if (client === 'pc') {
      const outputs = visualOutputs(pages.pc)
      for (const route of pages.pc) {
        commands.push(verifier(client, cwd, 'pnpm run verify:visual',
          [...pcVisualArgs(route, defaultPorts.pc), '--out', outputs.get(route), '--interactive']))
      }
    } else {
      commands.push(verifier(client, cwd, 'npm run verify:native'))
    }
  }
  return {
    workspaceRoot: root, target, blockers, routes: pages, realUserWalkthrough,
    states: ['default', 'loading', 'empty', 'error', 'offline', 'invalid', 'saved'],
    captureMatrix, commands,
    // Direct callers may annotate results. Keep subsequent plans pristine.
    ...structuredClone({ pixelGeometryThresholds, nativeFeelRubric, execution })
  }
}
