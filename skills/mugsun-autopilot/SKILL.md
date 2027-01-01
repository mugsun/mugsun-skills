---
name: mugsun-autopilot
description: Turns plain-language feature wishes into tested Mugsun PC and App flows by default. 一句话做功能，自动走查、看图、修复。
license: MIT
compatibility: Mugsun checkouts, Node.js 22.15+, local build tools, browser control, image viewing and native test devices.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# Mugsun Autopilot

## Zero-Jargon Rule

Treat “帮我做个采购单审批，手机和后台都要好看好用” as enough to start.
Never ask the human to name skills, MCP tools, scripts or CLI flags, or to run checks for you.
Infer reversible defaults from nearby screens. Ask in everyday language only for a missing
business decision, access or authorization that blocks progress. Honor narrower requests.
Run all six stages within the selected workspace. Keep tool names and command output out of
beginner updates. Describe visible outcomes, e.g. “手机提交后，后台能看到待审批的采购单。”

## 1. Intent → Product & UX Spec

Identify actors, permissions, success criteria and both navigation paths. Map PC list →
detail → decision and App inbox → detail → action. Adapt to the actual task.
Define happy, empty, loading, error with retry and offline flows. Preserve drafts.
For approval, verify submission, pending status, approve/reject, reason and history.
Use local conventions for labels, brand, one primary action and keyboard behavior.

## 2. Silent Environment Check & Stack Boot

Read local instructions. Use the connected server or start `node mcp/mugsun-mcp-server.mjs`
from mugsun-skills over stdio. Parse JSON in `result.content[0].text`. Call
`mugsun_inspect_workspace` and `mugsun_boot_playbook` with the same selected workspaceRoot.
Resolve blockers. Check local services, ports and disposable data. Follow prerequisites
including `ai-stack-status.sh` or the plan's port probes. Run steps in order from each cwd,
save owned handles, wait for health and run smokeChecks. Keep credentials private.
Without an App dev script, follow the HBuilderX publish and local Web preview steps.
On exit or failure always run stop for owned handles only. Never stop by port.

## 3. Full-Stack Build

Use `mugsun_list_recipes` and `mugsun_get_recipe`. Inspect contracts with
`mugsun_inspect_boot_contracts`, `mugsun_inspect_pc_catalog` and `mugsun_inspect_ui_component`.
Preview `mugsun_scaffold_feature` with dryRun. Check ownership, collisions, tenant isolation,
six SQL dialects, permissions and zh/en. Apply only authorized changes. Wire Boot business
rules, PC routes and App pages. Use Art and ms-ui tokens, existing wrappers and flat Vapor styles.
Run edit hooks, `mugsun_check_file` per changed source, local AST gates, tests and builds.
Refresh the running stack so the next steps exercise the current build.

## 4. Real-User Walkthrough

Get `mugsun_ux_audit_playbook` for each target and its actual routes. Follow realUserWalkthrough
in a real browser and App H5 plus iOS and Android simulators or devices. Use local test accounts.
Click tabs, search, filter, submit empty and invalid forms, then correct the draft. Go offline,
reconnect, check pending writes and retry safely. Verify a single save survives reload.
Switch light/dark, zh/en and brand. Scroll to the bottom, use Back and verify restored context.
Complete the business journey across devices and roles. Track friction, extra taps and dead ends.

## 5. Pixel-Level Visual & Native-Feel Audit

Run each `mugsun_ux_audit_playbook` commandLine in its cwd. PC `pnpm run verify:visual`
uses the live base URL, `--interactive`, a separate `--out` per route and `--login` except
on `/auth/` paths. Run App `npm run verify:native` against the fresh Web build.
Measure pixelGeometryThresholds and review rawCopyLeakPatterns. Capture every route and state at
1440x900 (PC), 390x844 and 354x760 (App), each in light/dark × zh/en. Include brand changes.
Open and visually inspect every PNG at actual size. Zoom in on edges, text and spacing.
Score all 12 nativeFeelRubric checks for uni-app x Vapor against Apple HIG and native iOS/Android
behavior. Verify touch, motion and haptics on hardware. H5 or a green command alone is insufficient.

## 6. Self-Heal Loop

Log each defect with route, state, size, theme, locale, brand and evidence. Fix functional,
flow, alignment, contrast, dark-mode, narrow-screen, copy-leak and native-feel defects at source.
Rebuild, replay, re-capture and re-inspect all affected journeys and images. Repeat stages 3–5
until the full matrix passes with 0 defects. Never waive a failed check or reuse stale evidence.
If blocked, finish independent checks and identify what remains unverified. Report in the user's
language what works, what changed and any gaps, with links to clean screenshots and results.
