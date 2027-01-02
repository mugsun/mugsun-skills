<div align="center">
  <a href="https://mugsun.com/en/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://mugsun.com/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://mugsun.com/logo.svg" />
      <img src="https://mugsun.com/logo.svg" alt="Mugsun" width="220" />
    </picture>
  </a>

  <h1>mugsun-skills</h1>

  <p><strong>Highly recommended for AI-assisted coding.
    Entirely optional without AI.</strong></p>
  <p>20 skills (1 default entry point, <code>mugsun-autopilot</code>,
    plus 19 specialist skills) · 10 local MCP tools · 8 development recipes</p>

  <p>
    <a href="https://github.com/mugsun/mugsun-skills/releases/latest"><img src="https://img.shields.io/github/v/release/mugsun/mugsun-skills?style=flat-square&color=1d84ff" alt="Release" /></a>
    <a href="https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mugsun/mugsun-skills/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
    <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent%20Skills-20%20Skills-7C3AED?style=flat-square" alt="Agent Skills: 20 Skills" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/mugsun/mugsun-skills?style=flat-square&color=2ea44f" alt="License: MIT" /></a>
  </p>

  <p>
    <a href="./README.md">简体中文</a> · <strong>English</strong>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="#installation">Install</a> ·
    <a href="#skill-catalog">Skill Catalog</a> ·
    <a href="https://start.mugsun.com">Create a project</a> ·
    <a href="https://mugsun.com/en/">Docs</a> ·
    <a href="https://gitee.com/mugsun/mugsun-skills">Gitee Mirror</a> ·
    <a href="./CHANGELOG.md">Changelog</a>
  </p>
</div>

## Say what you want to build

For a first try, stop at **L1** and review the plan. If you need a project,
create one with [Mugsun Start](https://start.mugsun.com) and open its folder
in your AI coding assistant.

### L1 Load the skills

Open a terminal in your project root. Run this command and select your
assistant and the default entry point,
[mugsun-autopilot](./skills/mugsun-autopilot/SKILL.md).

```sh
npx skills add mugsun/mugsun-skills
```

Send this prompt to the assistant. You can skip MCP and database setup.

> Plan a purchase order approval workflow. Explain who can submit and approve
> orders and how it works on mobile and in the admin panel. For now, only give
> me a plan. Do not modify files or start services.

### L2 Connect the local MCP server

To inspect a project or preview files, use Node.js 22.15+ and follow the
[local installation steps](#3-local-installer) with `--with-mcp` to connect
10 local tools. If GitHub is hard to reach, clone this repository from the
[Gitee mirror](https://gitee.com/mugsun/mugsun-skills).

The [8 recipes](./mcp/recipes.mjs) provide development guidance and review
steps for different scenarios. They share one scaffold preview for creating,
reading, updating and deleting records (CRUD). Your project still needs to
implement approval permissions, status changes and page integration.

### L3 Deliver across the backend, admin panel and mobile app

When you approve the plan and are ready to build, give the assistant access
to mugsun-boot, mugsun-pc and mugsun-app. The full environment requires
JDK 25, Maven, Node.js 22.15+, pnpm and local Docker. Some app projects also
require HBuilderX and Python 3.

Tell the assistant which projects it may edit and which services it may start.
It follows the steps below and asks you about business decisions as needed.

1. **Define the task.** Map who submits, approves and views an order on both screens. Cover success, empty results, loading, errors and working offline.
2. **Start the project.** The assistant checks the local setup, starts the services and confirms each one is ready.
3. **Build the feature.** Connect the backend, admin panel and mobile app. Check permissions, wording and data, then build and test.
4. **Try the whole task.** In a real browser, mobile web view and simulator or device, switch tabs, search, filter, submit empty and invalid forms, save, reopen, scroll to the bottom and go back. Switch themes, languages and brands. Look for wasted steps.
5. **Inspect every screenshot.** Review desktop at 1440×900 and mobile at 390×844 and 354×760 against 12 native-feel checks. Test gestures, motion and haptics on a device.
6. **Fix and verify.** Rebuild, repeat the walkthrough, capture fresh images
   and inspect them. The assistant shares results and screenshots and
   identifies remaining issues and anything it could not verify.

Full verification requires access to the selected projects, local services,
browser and device controls, and image viewing.

## Installation

Start with **mugsun-stack** for 10 skills including Autopilot. **mugsun-engineering** adds 10 workflow skills from planning through delivery. Pick one installation method below.

### 1. npx skills

Skip this command if you already ran it in L1. For a first install, run it
in your project root and select the agents and skills you need.

```sh
npx skills add mugsun/mugsun-skills
```

### 2. Claude Code

Add the [marketplace](./.claude-plugin/marketplace.json) once. Run either or both install commands.

```sh
claude plugin marketplace add mugsun/mugsun-skills
claude plugin install mugsun-stack@mugsun-skills
claude plugin install mugsun-engineering@mugsun-skills
```

### 3. Local installer

Clone the repository outside your project. Set `project` to the absolute path of an existing project. This example previews and then copies all 10 stack skills including Autopilot for Codex.

```sh
git clone https://github.com/mugsun/mugsun-skills.git
cd mugsun-skills
project="/path/to/your-project"
./scripts/install.sh --list
./scripts/install.sh --project "$project" --group stack --tool codex --with-mcp --dry-run
./scripts/install.sh --project "$project" --group stack --tool codex --with-mcp
```

The `--with-mcp` option adds the server entry to the project's `.mcp.json`. Keep this checkout. If your client only loads skills, connect the same local server in the client. The assistant can also start `node mcp/mugsun-mcp-server.mjs` here with Node.js 22.15+.

The examples below link the stack group for Claude Code, copy one skill for two tools, and preview removal of the engineering group.

```sh
./scripts/install.sh --project "$project" --group stack --tool claude --symlink
./scripts/install.sh --project "$project" --skill mugsun-db --tool codex --tool cursor
./scripts/install.sh --project "$project" --group engineering --tool codex --clean --dry-run
```

- The [installer](./scripts/install.sh) copies all skills to the project's `.agents/skills/` by default. Filter with `--group stack|engineering|all`. Both `--skill` and `--tool` are repeatable.
- Codex and Antigravity share `.agents/skills/`. Claude Code uses `.claude/skills/` and HBuilderX uses `.hbuilderx/uni-agent/skills/`. See `./scripts/install.sh --help` for other tools or use `--target DIR` for an exact skills directory.
- Rerun the copy command to update. With `--symlink`, keep the checkout in place and update the source. Back up local edits before replacing an installed skill.
- `--clean` removes selected installations. For a symlink it removes only the link. Preview with `--dry-run` and remove that flag once you have checked the destinations.

## Harness v3.0

The [unified MCP server](./mcp/mugsun-mcp-server.mjs) exposes 10 local MCP
tools over stdio. The assistant follows [AGENTS.md](./AGENTS.md) and
[llms.txt](./llms.txt) to start the server and execute the JSON plans
returned by `mugsun_boot_playbook` and `mugsun_ux_audit_playbook`.

1. Discover projects with `mugsun_inspect_workspace`. Use `mugsun_list_recipes`
   and `mugsun_get_recipe` to choose from
   [8 development recipes](./mcp/recipes.mjs).
2. Check migration versions, icons and component contracts with `mugsun_inspect_boot_contracts`, `mugsun_inspect_pc_catalog` and `mugsun_inspect_ui_component` as needed.
3. Preview Boot, PC and mobile files with `mugsun_scaffold_feature` or the [scaffolder CLI](./scripts/mugsun-scaffold.mjs). After review, replace `--dry-run` with `--apply` to write files. Run `mugsun_check_file` on each file.
4. Supply each `target` and its actual `routes` to the [UX audit plan](./mcp/ux-audit-playbook.mjs). Run each complete `commandLine` in its checkout. PC runs `pnpm run verify:visual` with the route, local base URL and `--interactive`. App runs `npm run verify:native`. Open every PNG across light/dark and zh/en.

```sh
./scripts/install.sh --project "$project" --group stack --with-mcp --with-hooks --dry-run
node scripts/mugsun-scaffold.mjs --list-recipes
node scripts/mugsun-scaffold.mjs --name purchase-order --out "$project" --dry-run --json
node scripts/post-edit-guard.mjs --file "$project/s1.vue" --strict
python3 -IBS skills/mugsun-db/scripts/convert-new.py --check-file "$project/s1.sql" --dialect auto --json
```

The installer flags work independently. Remove `--dry-run` from the install command to merge the project’s `.mcp.json` and `.claude/hooks.json`. Keep this checkout in place. Substitute your files for the examples. The [post-edit hook](./hooks/hooks.json) checks only the edited file and reports findings immediately. Use `--strict` to exit 1 on findings.

The [token-stream SQL parser](./skills/mugsun-db/scripts/convert-new.py) works outside Git. It skips comments and dollar-quoted bodies, checks reserved names, soft-delete filters and Oracle empty defaults, and infers the dialect from migration directories. Override with `pg|mysql|dm|oracle|sqlserver|opengauss`. The example uses only the standard library. Regular Python runs can also use the optional `sqlglot` backend.

## Migrating from v1 to v2

All skills now live in [`skills/`](./skills/). Update script paths to `skills/<name>/scripts/…` and repoint old symlinks to the new directories under `skills/`. Replace `mugsun-design` with `mugsun-boot` in prompts and project rules for the monolith.

```sh
./scripts/install.sh --project "$project" --tool codex --skill mugsun-boot --prune-legacy --dry-run
./scripts/install.sh --project "$project" --tool codex --skill mugsun-boot --prune-legacy
```

Use the original destination by adjusting `--tool` or supplying `--target`. This example installs the renamed skill before removing the legacy entry. Omit `--skill mugsun-boot` to refresh the full set. Both regular installs and `--clean` preserve the old name unless you specify `--prune-legacy`.

## Skill Catalog

### mugsun-stack · 10 skills

| Skill | Example request | Scope and output |
| --- | --- | --- |
| [mugsun-autopilot](./skills/mugsun-autopilot/SKILL.md) | Add purchase order approvals | Default workflow from a plain-language wish through implementation, walkthroughs, image review and fixes |
| [mugsun-boot](./skills/mugsun-boot/SKILL.md) | Add work orders to the monolith | Entities, endpoints, tenant isolation, permissions and guard tests |
| [mugsun-db](./skills/mugsun-db/SKILL.md) | Add a unique constraint | Flyway V migrations across six main database dialects or T migrations across two tracking dialects |
| [mugsun-cloud](./skills/mugsun-cloud/SKILL.md) | Connect two microservices | Cell services, gateway routes and Spring 7 contracts |
| [mugsun-core](./skills/mugsun-core/SKILL.md) | Maintain shared Java artifacts | BOM, utility library, Spring Boot 4 starters and Javadoc |
| [mugsun-pc](./skills/mugsun-pc/SKILL.md) | Build an admin list and actions | Vue 3.5, Element Plus, routes and button permissions |
| [mugsun-ui](./skills/mugsun-ui/SKILL.md) | Theme a mobile form | ms-ui components, tokens and validation in a uni-app x Vapor host |
| [mugsun-app](./skills/mugsun-app/SKILL.md) | Use an existing scanner on an app screen | App routes, adapters, project skills and local MCP tools |
| [mugsun-uniappx-sdk](./skills/mugsun-uniappx-sdk/SKILL.md) | Implement a native scanner bridge | UTS plugins, API snapshots and verification across five platforms |
| [mugsun-track](./skills/mugsun-track/SKILL.md) | Capture browser clicks | Client SDK, consent and withdrawal, masking and replay |

### mugsun-engineering · 10 skills

| Skill | Example request | Scope and output |
| --- | --- | --- |
| [mugsun-plan](./skills/mugsun-plan/SKILL.md) | Plan this session | Scope, dependencies, checks and completion criteria |
| [mugsun-spec](./skills/mugsun-spec/SKILL.md) | Specify an export API | Contracts, data rules, permissions and numbered acceptance cases |
| [mugsun-roadmap](./skills/mugsun-roadmap/SKILL.md) | Resume a milestone | Reconciled progress, blockers and the next action in the roadmap |
| [mugsun-tdd](./skills/mugsun-tdd/SKILL.md) | Lock in a known fix with TDD | Failing assertion, minimal fix and rerun after refactoring |
| [mugsun-debug](./skills/mugsun-debug/SKILL.md) | Diagnose intermittent login failures | Reproduction steps, first divergence and evidence of the cause |
| [mugsun-patrol](./skills/mugsun-patrol/SKILL.md) | Check project health | Targeted probes and a report with priorities and skipped checks |
| [mugsun-audit](./skills/mugsun-audit/SKILL.md) | Review a change without editing it | File and line findings, blockers, evidence gaps and a merge recommendation |
| [mugsun-doc](./skills/mugsun-doc/SKILL.md) | Sync the website and English guides | Pages, navigation, screenshot IDs and upstream baseline checks |
| [mugsun-article](./skills/mugsun-article/SKILL.md) | Turn a benchmark into an article | Evidence, Markdown, optional channel exports and prepublication checks |
| [mugsun-commit](./skills/mugsun-commit/SKILL.md) | Commit locally | Staged scope, changelog, commit message and separate authorization for a push |

## Progressive disclosure

Agents select a skill from its bilingual description and read the workflow in `SKILL.md`. They open files in `references/` for detailed checks and run tools in `scripts/` only when needed. Keep the entire skill directory together when installing.

- The [migration converter](./skills/mugsun-db/scripts/convert-new.py) accepts `--dry-run` to preview a single unreleased main database migration. Tracking migrations have their own sequence and require manual alignment across PostgreSQL and MySQL.
- The [patrol runner](./skills/mugsun-patrol/scripts/run-patrol.sh) needs Bash, Node.js and Git. `--single-repo` checks staged and unstaged Git diffs only. Set `MUGSUN_ROOT` to the target project when using a source checkout or symlink. See the [probe guide](./skills/mugsun-patrol/references/probes.md) for full integration prerequisites.

### Sources of truth (SSOT)

Check the target repository's `AGENTS.md`, source, installed versions and tests. Each project owns its implementation and local rules.

| Source | Ownership |
| --- | --- |
| [mugsun-uniappx-ui](https://github.com/mugsun/mugsun-uniappx-ui) | Owns component implementations, types, demos and releases. Use `mugsun-ui` in the host app and confirm APIs against the installed `web-types.json` and declarations. |
| `mugsun-app` | Owns app screens, adapters, MCP tools and seven local `mugsun-app-*` skills. This repository ships only the unsuffixed router. Installation and cleanup preserve the app's own skills. |
| [mugsun-core](https://github.com/mugsun/mugsun-core) | Owns the BOM, utilities, starter APIs and versions. [mugsun-boot](https://github.com/mugsun/mugsun-boot) owns monolith business logic. The `mugsun-start` catalog defines scaffold choices. |

See [mugsun-pc](https://github.com/mugsun/mugsun-pc) for the admin console and [mugsun-track](https://github.com/mugsun/mugsun-track) for browser analytics. [mugsun-docs](https://github.com/mugsun/mugsun-docs) maintains the website and bilingual guides.

## Contributing and license

Read the [contribution guide](./CONTRIBUTING.md) and record user-visible changes in the [changelog](./CHANGELOG.md). Report security issues privately through the [security policy](./SECURITY.md). This project uses the [MIT license](./LICENSE).
