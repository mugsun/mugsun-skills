---
name: mugsun-app
description: Builds Mugsun uni-app x business pages when wiring mobile screens, adapters or MCP. 在 App 里调用扫码页面、接入现成的 SDK 能力和分享功能。不用于 UTS 桥接或组件库。
license: MIT
compatibility: Works with a mugsun-app checkout. Local CLI and stdio MCP require Node.js 22.15+ and npm. Offline guidance works without MCP.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
  repo: mugsun-app
---

# Mugsun App router

## Discover the project

Stay in the selected workspace. Check package.json, AGENTS.md, config/routes.ts,
scripts/plan-feature.mjs and tools/mcp-server.mjs for versions and commands.
Confirm the uni-app x layout. If absent, explain the starter layout and
request the app checkout. Route standalone UI work to mugsun-ui when available.
Never search sibling repositories or assume a backend exists.

Harness v3.0 MCP Golden Path · `mugsun_inspect_workspace` → `mugsun_get_recipe` → `mugsun_inspect_ui_component` (optional `mugsun_inspect_boot_contracts`, `mugsun_inspect_pc_catalog`) → preview `mugsun_scaffold_feature` → `mugsun_check_file` per file.

## Select the smallest relevant set

Load .agents/skills/<name>/SKILL.md relative to the app root.
Use the build dispatcher for multi-step tasks, then load specialists as needed.

| Task | Project skill | Local MCP tools |
| --- | --- | --- |
| Plan or scaffold | mugsun-app-build | plan_feature, get_architecture, get_routes, scaffold_tab, scaffold_page, scaffold_module |
| Choose a scenario | mugsun-app-recipes | get_recipe, recommend_addons |
| Wire services and mocks | mugsun-app-backend | get_apis |
| Check installed UI and wrappers | mugsun-app-ms-ui | list_addons, get_components, inspect_component, verify_component_usage |
| Refine layout and theme | mugsun-app-ui-craft | get_tokens |
| Check Vapor and page contracts | mugsun-app-vapor-redlines | check_code_snippet, verify_vapor, check_page_contract |
| Brand, trim or release | mugsun-app-ship | apply_brand, plan_cleanup, check_release |

## Execute and verify

1. Prefer the configured project MCP. For stdio use node tools/mcp-server.mjs
   from the app root. Initialize, send notifications/initialized and discover
   tools/list and prompts/list. Check each inputSchema and parsed result.
   Preview writes with dryRun enabled. Apply only requested changes.
2. Without MCP, inspect package scripts and run npm run plan -- "<requirement>".
   Use project generators for registration. Without a specialist, read the
   project contract and relevant source. Report any unavailable capability.
3. mugsun-ui owns generic component APIs. Check the installed
   uni_modules/ms-ui/llms-index.json and web-types.json for actual contracts.
   The app owns app-page, addon installation, routes, adapters and gates.
   Keep mock dispatch explicit. Verify private endpoints with contract tests.
4. Check snippets and page contracts. Run npm run check:all and distinguish
   skipped checks from passes. Report platform results only when exercised.
   Release checks require the release skill and actual build prerequisites.

## Ownership

The installer owns this unsuffixed router. The app owns mugsun-app-* under
.agents/skills and its .hbuilderx/uni-agent/skills mirror. Use npm run
sync:skills -- --check for drift and npm run check:skills for references.
Regenerate the mirror only after editing app-owned sources. Never overwrite
unrelated skills, vendored modules, credentials or local environment files.
