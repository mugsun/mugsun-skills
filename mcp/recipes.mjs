// Recipes describe integration points. Only applicable repositories appear in each map.
const boot = 'mugsun-boot/mugsun-boot-core/src/main'
const pc = 'mugsun-pc/src'
const crud = {
  boot: [boot + '/java/com/mugsun/boot/{package}/{entity,mapper,service,controller}/',
    boot + '/resources/db/migration{,-mysql,-dm,-og,-oracle,-sqlserver}/V{version}__{snake}.sql'],
  pc: [pc + '/api/{kebab}.ts', pc + '/views/{domain}/{kebab}/index.vue',
    pc + '/views/{domain}/{kebab}/modules/{kebab}-dialog.vue', pc + '/locales/langs/{zh,en}.json']
}
const desktop = ['Vue 3', 'Element Plus', 'Art', 'Spring Boot', 'MyBatis-Flex', 'Flyway']
const actions = { create: 'save', edit: 'save', delete: 'remove', query: 'list', export: 'export', submit: 'save' }

export const defaultVisualRoute = '/system/purchase-order'
// A literal shell argument. No URL decoding, dot segments or shell metacharacters.
export const visualRoutePattern = /^\/(?:[A-Za-z0-9_-]+(?:[./][A-Za-z0-9_-]+)*\/?)?$/

export function pcVisualArgs(route, pcPort) {
  if (typeof route !== 'string' || !visualRoutePattern.test(route)) throw new TypeError('Invalid PC route')
  if (!Number.isInteger(pcPort) || pcPort < 1 || pcPort > 65535) throw new TypeError('Invalid PC port')
  const args = ['--route', route, '--base-url', 'http://127.0.0.1:' + pcPort]
  if (!route.startsWith('/auth/')) args.push('--login')
  return args
}

export function pcVisualGatesFor(route, pcPort) {
  return [
    {
      script: 'verify:visual', file: 'scripts/ai-visual-verify.mjs',
      command: 'pnpm run verify:visual ' + pcVisualArgs(route, pcPort).join(' '),
      when: 'Use when package.json defines verify:visual and scripts/ai-visual-verify.mjs is present. Substitute the changed route and PC port.'
    },
    {
      script: 'test:ui-check', command: 'pnpm run test:ui-check',
      when: 'Use only if the preferred verifier is unavailable and package.json defines test:ui-check.'
    }
  ]
}

export const pcVisualGates = pcVisualGatesFor(defaultVisualRoute, 3006)

function craftContract(fileMap, layout, tokens, summary, states) {
  const mobile = Boolean(fileMap.mobile)
  const consumerOnly = Boolean(fileMap.cloud)
  const cwd = mobile ? 'mugsun-app' : 'mugsun-pc'
  const commands = mobile
    ? [{ command: 'node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict' }]
    : [{ command: 'pnpm run typecheck' }, { command: 'pnpm run check:wild-buttons' }, ...pcVisualGates]
  const layoutBlocks = mobile
    ? ['app-hero-card', 'app-metric-strip', 'app-filter-bar', 'app-section-card']
    : consumerOnly ? ['Request summary', 'Result list', 'Retry panel'] : layout.flatMap(row => row.components)
  return {
    uiCraft: {
      target: consumerOnly ? 'PC consumer only, when changed. Never scaffold a UI for the RPC itself.' : cwd,
      layoutBlocks,
      hierarchy: mobile
        ? 'Apple HIG: one hero action, compact metrics, scoped filters and grouped inset sections. Check app wrappers before use.'
        : 'Lead with the current task and one primary action. Align labels and numeric columns. Keep secondary actions quiet.',
      interaction: mobile
        ? 'Use 44px minimum targets, scalable text and one safe-area inset. Keep footer actions above the keyboard.'
        : 'Preserve keyboard order and visible focus. Return focus to the trigger on close. Contain scrolling inside wide tables.',
      tokens: [...tokens],
      theme: 'Resolve surface, text, border and accent from the local theme. Check contrast in both themes. Pair color with text.',
      states: {
        default: consumerOnly ? 'Display a successful response in the consuming view' : summary,
        loading: consumerOnly ? 'Keep the result frame stable while waiting' : states.loading,
        empty: consumerOnly ? 'Explain an empty result and offer a new query' : states.empty,
        error: consumerOnly ? 'Show a safe error and retry only idempotent requests' : states.error,
        darkNarrow: states.dark + '. ' + states.mobile390 + '. Check dark mode at 390px and 354px without page overflow.'
      }
    },
    visualVerify: {
      appliesTo: consumerOnly ? 'Changed PC consumer only' : cwd,
      commands: commands.map(entry => ({ cwd, ...entry })),
      widths: [390, 354],
      loop: [
        'Run applicable commands from their checkouts. Respect each when condition. Report failures separately from missing tools.',
        mobile
          ? 'Open the changed H5 route from mugsun_boot_playbook. Check large text, safe areas and keyboard on a device too.'
          : 'Inspect the changed route at 1440x900 in zh-light, en-light, zh-dark and en-dark. Submit an empty form where applicable.',
        'Capture default, loading, empty and error. Repeat in dark mode at 390px and 354px with long labels.',
        'Inspect screenshots for clipping, contrast, alignment, overflow and covered actions. Exercise retry and focus recovery.',
        'Fix the source, rerun commands and recapture failed cases. Attach evidence by route, state, theme and width or flag what remains unverified.'
      ]
    }
  }
}

function recipe(id, title, enTitle, summary, regions, states, guardrails, fileMap = crud,
  stack = desktop, overrides = {}) {
  const layoutAnatomy = Object.entries(regions).map(([region, components]) => ({ region, components }))
  const statesByName = { loading: states[0], empty: states[1], error: states[2], dark: states[3], mobile390: states[4] }
  const tokens = fileMap.mobile
    ? ['var(--ms-color-primary)', 'var(--ms-color-bg)', 'var(--ms-color-text)']
    : ['var(--el-bg-color)', 'var(--el-text-color-primary)', 'var(--el-border-color-light)',
      'var(--el-color-primary)', 'var(--art-main-bg-color)']
  return {
    id, title, enTitle, summary, stack, layoutAnatomy,
    designTokenConstraints: {
      tokens,
      policy: 'Use semantic theme variables only. Verify both themes, contrast and keyboard focus. No literal colors.'
    },
    states: statesByName,
    ...craftContract(fileMap, layoutAnatomy, tokens, summary, statesByName),
    permissionCodes: { pattern: '{domain}:{kebab}:{action}', actions: { ...actions, ...overrides } },
    guardrails, fileMap
  }
}

export const RECIPES = [
  recipe('crud-standard', '标准后台增删改查', 'Standard Admin CRUD',
    'Filter, page, edit and remove tenant records with six matching Flyway migrations.',
    { filters: ['ArtSearchBar'], results: ['ElCard', 'ArtTableHeader', 'ArtTable'], editor: ['FormDialog', 'ElForm'] },
    ['Keep headers visible during paging', 'Offer clear filters or permitted create', 'Retry the last applied query',
      'Use themed row hover and dialog surface', 'Collapse filters and use mobile pagination'],
    ['Whitelist write fields and derive tenant server-side', 'Guard each mutation and close dirty dialogs explicitly',
      'Index only live rows in all six dialects']),
  recipe('tree-table', '层级树表', 'Hierarchical Tree Table',
    'Browse lazy branches, retain expanded keys and reparent through a Boot tree service.',
    { toolbar: ['ArtSearchBar', 'Expand controls'], tree: ['ArtTable', 'Lazy children'], editor: ['ElTreeSelect', 'FormDialog'] },
    ['Spin only the expanding branch', 'Offer first root', 'Retry failed children in place',
      'Theme indentation guides', 'Move parent selector into a full-width sheet'],
    ['Use stable IDs for expanded keys', 'Reject self and descendant parents in the service under a write lock',
      'Check tenant ownership and prevent orphan deletes'],
    { ...crud, boot: [...crud.boot, boot + '/java/com/mugsun/boot/{package}/service/{Pascal}TreeService.java'] }),
  recipe('master-detail', '主从单据与明细', 'Master-Detail Split / Order + Line Items',
    'Select an order and edit its line items as one transactional unit.',
    { master: ['ArtSearchBar', 'ArtTable'], detail: ['ElDrawer', 'Line item sub-table'], summary: ['Totals', 'Save'] },
    ['Keep order context during line fetch', 'Offer add line', 'Keep drafts after rollback',
      'Separate totals with semantic borders', 'Replace split panes with full-width drawer'],
    ['Verify child ownership and set foreign keys server-side', 'Save parent and children in one transaction',
      'Recompute totals and reject stale revisions'],
    { ...crud, boot: [...crud.boot, boot + '/java/com/mugsun/boot/{package}/entity/{Pascal}Line.java'],
      pc: [...crud.pc, pc + '/views/{domain}/{kebab}/modules/lines-drawer.vue'] }),
  recipe('dashboard-cockpit', '运营驾驶舱', 'Operational Cockpit',
    'Compare time windows with a KPI stat grid and responsive charts.',
    { filters: ['Date range', 'ArtSearchBar'], overview: ['ElStatistic', 'KPI grid'], trends: ['Responsive charts', 'Accessible data table'] },
    ['Match skeleton heights to final cards', 'Distinguish zero from no observations', 'Retry a single panel',
      'Redraw chart axes and tooltips on theme changes', 'Stack cards at 390px and abbreviate axis ticks'],
    ['Cancel stale requests and dispose observers', 'Show time zone and aggregation window', 'Scope aggregates by tenant'],
    { pc: [pc + '/views/{domain}/{kebab}/index.vue', pc + '/api/{kebab}.ts'],
      boot: [boot + '/java/com/mugsun/boot/{package}/service/{Pascal}MetricsService.java'] }),
  recipe('approval-drawer', '审核审批抽屉', 'Review & Approval Drawer',
    'Review evidence, capture a decision and append an immutable audit trail.',
    { queue: ['ArtTable', 'ElTag'], evidence: ['ElDrawer', 'ElTimeline'], decision: ['Comment', 'Approve', 'Reject'] },
    ['Disable decisions until history loads', 'Show pending first review', 'Reload a stale decision before retry',
      'Pair status colors with labels', 'Pin actions below a scrolling timeline'],
    ['Require rejection comments and decision permission', 'Apply conditional status update and audit insert atomically',
      'Derive actor and timestamp from trusted context'],
    { ...crud, pc: [...crud.pc, pc + '/views/{domain}/{kebab}/modules/review-drawer.vue'] }, desktop, { submit: 'approve' }),
  recipe('settings-center', '分组设置中心', 'Grouped Settings Center',
    'Edit grouped settings with explicit save and reset confirmation.',
    { navigation: ['Vertical ElTabs'], group: ['ElForm', 'Field help'], actions: ['Save', 'Reset', 'ElMessageBox'] },
    ['Lock fields until snapshot loads', 'Explain missing editable groups', 'Keep changes on validation failure',
      'Use themed dividers and focus rings', 'Switch vertical tabs to scrollable top tabs'],
    ['Confirm dirty tab changes and navigation', 'Reset to last saved snapshot', 'Whitelist editable keys and validate on server']),
  recipe('mobile-workorder', '移动工单', 'uni-app x Vapor Mobile Workorder',
    'Search and progress work orders with native page slots and privacy consent.',
    { page: ['ms-page', 'ms-search'], body: ['ms-list-page', 'ms-empty'], '#footer': ['Primary action'], '#overlay': ['Consent', 'Feedback'] },
    ['Debounce and show list skeleton', 'Clear search from ms-empty', 'Retry without losing scroll',
      'Use ms theme variables with fallbacks', 'Respect safe areas and keep touch targets at least 44px'],
    ['Request consent before collecting device data', 'Declare MP static children from registry', 'Use flat single-class Vapor styles'],
    { mobile: ['mugsun-app/pages/{kebab}/index.uvue', 'mugsun-app/pages.json', 'mugsun-app/uni_modules/ms-ui/registry.json'],
      boot: crud.boot }, ['uni-app x', 'Vapor', 'UTS', 'ms-ui', 'Spring Boot']),
  recipe('cloud-inner-rpc', '云端内部服务调用', 'Mugsun Cloud Inner RPC',
    'Expose a Spring 7 @HttpExchange client through a tenant-aware internal service boundary.',
    { ingress: ['Gateway route', 'Auth filter'], contract: ['@HttpExchange', 'Typed DTO'], service: ['Tenant context', 'Inner controller'] },
    ['Bound connection and response deadlines', 'Return typed empty lists', 'Map downstream errors without leaking details',
      'Use themed client error badges', 'Keep caller payloads paged for narrow clients'],
    ['Propagate verified tenant and auth only', 'Block public access to inner routes at gateway',
      'Retry idempotent calls only and keep HTTP outside transactions'],
    { cloud: ['mugsun-cloud/{service}-api/src/main/java/{package}/{Pascal}Client.java',
      'mugsun-cloud/{service}/src/main/java/{package}/{Pascal}InnerController.java',
      'mugsun-cloud/mugsun-gateway/src/main/resources/application.yml'] }, ['Spring 7', '@HttpExchange', 'Spring Cloud Gateway'])
]

export function listRecipes() {
  return RECIPES.map(({ id, title, enTitle, summary, stack }) => ({ id, title, enTitle, summary, stack }))
}

export function getRecipe(id) {
  return RECIPES.find(recipe => recipe.id === id) ?? null
}
