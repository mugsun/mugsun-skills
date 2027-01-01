# Working with Mugsun

This checkout contains 19 skills (9 stack, 10 engineering) and the stdio
server. The runnable products live in their own checkouts. Use only the
workspace the user selected. Follow each target's local instructions.

## Boot a local stack

1. Start `node mcp/mugsun-mcp-server.mjs` here with Node 22.15+. Use an
   MCP client or send one JSON-RPC request per line. Parse the JSON in
   `result.content[0].text`. Call `tools/list` to see the nine input schemas.
2. Call `mugsun_inspect_workspace` and `mugsun_boot_playbook` with the same
   absolute `workspaceRoot` containing mugsun-boot, mugsun-pc and mugsun-app.
   A single checkout is valid for inspection. Never search its parent.
3. The playbook plans only. If `ready` is false, resolve `blockers` first.
   Check that Docker is local and client API targets point at the local Boot.
   Keep credentials in memory. Do not read environment files or print secrets.
4. Follow `execution`. Run `prerequisites` then `steps` in order. Use each
   absolute `cwd` as the process directory. Require JDK 25, Maven, Node 22+,
   pnpm and Docker. In mugsun-boot the preflight prefers
   `bash scripts/ai-stack-status.sh --json`. The plan probes ports directly
   when the script is absent or ports change. Save each container ID and
   isolated process group ID.
5. Poll each `health` command before advancing. The disposable profile starts
   PostgreSQL 5432 and Redis 6379, then Boot 8080, PC 3006 and App H5 5173.
   To override host ports pass e.g. `"ports":{"boot":18080,"pc":13006}` to
   the playbook. Keys are `postgres`, `redis`, `boot`, `pc` and `app`.
   Use distinct integers from 1 to 65535, including unchanged defaults.
   App requires a port-aware `dev:h5` or `dev` script. Abort on port conflicts.
6. Run `smokeChecks`. Record OpenAPI coverage and any skipped Actuator or
   live-client checks. On failure or completion run `stop` in order for owned
   handles only. Container data is temporary. Never stop by port.

## Implement a feature

- Pick an ID with `mugsun_list_recipes` and load `mugsun_get_recipe`.
  Read its file map, permissions, guardrails, `uiCraft` and `visualVerify`.
- Call `mugsun_inspect_boot_contracts` with `bootDir` for Flyway, tenant,
  menu and i18n constraints. Check all six dialects before allocating SQL.
- Call `mugsun_inspect_pc_catalog` with `pcDir` for tokens, icons and locales.
  Call `mugsun_inspect_ui_component` with App's `uiDir` and a component
  `query` for props, slots, events and mini-program dependencies.
- Preview `mugsun_scaffold_feature` with an absolute `outDir` equal to the
  workspace root. For example, pass `name` = `purchase-order`, `recipe` =
  `crud-standard`, `targets` = `["boot","pc","mobile"]` and `dryRun` = true.
  Review collisions, ownership, permissions and locale changes. Only for an
  authorized write, remove `dryRun` and set `apply` to true. The generator
  emits CRUD. Implement recipe-specific behavior and App route wiring locally.

## Make the interface usable

- PC should have one primary action, aligned filters, readable ArtTable rows
  and a focused editor. Use the installed Element Plus and Art theme tokens.
  Preserve keyboard order, restore focus on close and contain table scroll.
- For App, check local wrappers before composing Apple HIG blocks in order
  from `app-hero-card` through `app-metric-strip`, `app-filter-bar` and
  `app-section-card`. Use ms-ui tokens, 44px targets and one safe-area inset.
  Test large text and the keyboard. Keep Vapor styles flat and single-class.
- Show real content, a stable loading skeleton, an actionable empty state,
  recoverable errors and dark mode at 390px and 354px. Pair color with labels.

## Verify and report

1. Run `mugsun_check_file` on every changed source with its absolute
   `filePath`. Enable `lint` for PC and `doctor` for App. Inspect degraded
   tools. Run the target's parser, AST and build gates from its own checkout.
2. In mugsun-boot run `mvn -B -pl mugsun-boot-core,mugsun-boot-server -am test`.
   In mugsun-pc run `pnpm run typecheck`, `pnpm run check:wild-buttons` and
   the selected `visualChecks` command. Pass the changed page as `route` to
   `mugsun_boot_playbook`. Use a literal path without query or fragment.
   When package.json defines `verify:visual` and `scripts/ai-visual-verify.mjs`
   exists, the default example uses the following command. Replace the route
   with the actual page. The playbook sets the base URL from `ports.pc`.
   `pnpm run verify:visual --route /system/purchase-order --base-url http://127.0.0.1:3006`
   Otherwise use `pnpm run test:ui-check` if available. A failing verifier
   must be fixed before retrying. In mugsun-app run
   `node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict` and the
   local `verify_vapor` and `check_page_contract` tools where available.
3. Run the recipe's visual loop. Inspect zh/en and light/dark screenshots.
   Manually check empty submit, narrow widths and retry. Fix and recapture.
   Report the route, state, width, evidence, failures and skipped checks.
4. For changes here run `python3 scripts/validate_skills.py`,
   `python3 -m unittest discover -s tests` and `node --test`. Preserve the
   roster and the 80-line, 6,000-byte limit on every SKILL.md.
