<div align="center">
  <a href="https://mugsun.com/en/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://mugsun.com/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://mugsun.com/logo.svg" />
      <img src="https://mugsun.com/logo.svg" alt="Mugsun" width="220" />
    </picture>
  </a>

  <h1>mugsun-skills</h1>

  <p><strong>13 battle-tested Agent Skills for AI coding assistants on the Mugsun platform — planning, API specs, roadmaps, module design, 6-dialect migrations, uni-app x Vapor UI, Red-Green TDD, root-cause debugging, automated patrol, code review, bilingual docs, technical articles, and conventional commits.</strong></p>

  <p>
    <a href="https://github.com/mugsun/mugsun-skills/releases/latest"><img src="https://img.shields.io/github/v/release/mugsun/mugsun-skills?style=flat-square&color=1d84ff" alt="Release" /></a>
    <a href="https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mugsun/mugsun-skills/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
    <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent%20Skills-13%20Skills-7C3AED?style=flat-square" alt="Agent Skills: 13 Skills" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/mugsun/mugsun-skills?style=flat-square&color=2ea44f" alt="License: MIT" /></a>
  </p>

  <p>
    <a href="./README.md">简体中文</a> · <strong>English</strong>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="#30-second-quick-start">Quick Start</a> ·
    <a href="#13-skill-catalog">Skill Catalog</a> ·
    <a href="https://mugsun.com/en/">Docs</a> ·
    <a href="https://gitee.com/mugsun/mugsun-skills">Gitee Mirror</a> ·
    <a href="./CHANGELOG.md">Changelog</a>
  </p>
</div>

---

## Why Structured Engineering Skills?

On real enterprise Spring Boot 4, Vue 3, and multi-dialect SQL codebases, ad-hoc prompts routinely cause AI coding agents to skip design, stack speculative bug patches, write fake-green mocks, or break PostgreSQL/MySQL/Dameng/openGauss/Oracle/SQL Server compatibility.

`mugsun-skills` packages Mugsun's production engineering discipline into **13 composable [Agent Skills](https://agentskills.io)** wired directly into repository guard tests, mutation gates, and CI checks:

| Common AI Agent Failure | Ad-hoc Prompting | With `mugsun-skills` |
| --- | --- | --- |
| **Coding before alignment** | Jumps straight into edits with mismatched APIs and permissions | `mugsun-plan` & `mugsun-spec` lock down scope, `R<T>` contracts, and permission codes before touching code |
| **Breaking multi-dialect SQL** | Hits reserved words, drops `NOT NULL` in MySQL, or breaks Oracle empty strings | `mugsun-db` enforces same-number 6-dialect Flyway migrations, reserved-word bans, and `>= 255` secret/cipher widths backed by `SqlReservedWordGuardTest` |
| **Patch stacking & fake-green tests** | Masks symptoms after guesses; bare `ObjectMapper` hides production serialization bugs | `mugsun-debug` enforces evidence-first tracing + a 2-round circuit breaker; `mugsun-tdd` requires real failing tests, production-parity Jackson, and critical-class mutation testing |
| **Rubber-stamp reviews & silent regressions** | Vague feedback misses cross-tenant leaks or dark/mobile UI breakage | `mugsun-patrol` runs [`run-patrol.sh`](./mugsun-patrol/scripts/run-patrol.sh) to generate `PATROL_REPORT.md`; `mugsun-audit` grades findings (`file:line` + fix) across Blocker / Suggestion / Optional |

### End-to-End Engineering Loop

```mermaid
flowchart LR
    PLAN["1. Plan & Contract<br/>plan · spec · roadmap"]
    DESIGN["2. Design & Migrations<br/>design · db · ui"]
    BUILD["3. Build & Debug<br/>tdd · debug"]
    SHIP["4. Patrol, Audit, Docs & Ship<br/>patrol · audit · doc · article · commit"]

    PLAN -->|"approved plan & spec"| DESIGN
    DESIGN -->|"schema & module skeleton"| BUILD
    BUILD -->|"green tests & guards"| SHIP
    SHIP -.->|"P0/P1 or blockers"| BUILD
```

## 30-Second Quick Start

Each skill lives in its own folder containing a `SKILL.md` with YAML frontmatter — compatible with **Antigravity**, **Claude Code**, **Codex**, **Cursor**, **Trae**, **Qoder**, **Windsurf**, **Cline / Roo Code**, **HBuilderX Uni-Agent**, and any assistant supporting the [Agent Skills](https://agentskills.io) format.

### 1. Clone and Install into Your Skill Folder

```bash
# GitHub
git clone https://github.com/mugsun/mugsun-skills.git

# Gitee mirror (recommended in China mainland)
git clone https://gitee.com/mugsun/mugsun-skills.git

# Option A (macOS / Linux): Copy into your project skill folder (Claude Code example)
mkdir -p your-project/.claude/skills
cp -r mugsun-skills/mugsun-* your-project/.claude/skills/

# Option B (macOS / Linux): Symlink for effortless updates via `git pull`
mkdir -p your-project/.claude/skills
for d in "$(pwd)"/mugsun-skills/mugsun-*; do
  ln -sfn "$d" your-project/.claude/skills/"$(basename "$d")"
done
```

Windows PowerShell install (replace `.claude\skills` with your target tool path below):

```powershell
git clone https://gitee.com/mugsun/mugsun-skills.git
New-Item -ItemType Directory -Force -Path "your-project\.claude\skills" | Out-Null
Get-ChildItem -Directory "mugsun-skills\mugsun-*" | ForEach-Object {
  Copy-Item -Recurse -Force $_.FullName -Destination "your-project\.claude\skills\"
}
```

<details>
<summary>Skill folder paths across AI coding assistants (swap target path as needed, or install a single skill)</summary>

| AI Coding Assistant | Project Skill Folder | User / Global Skill Folder |
| --- | --- | --- |
| **Antigravity** | `your-project/.agents/skills/` | `~/.gemini/antigravity/skills/` |
| **Claude Code** | `your-project/.claude/skills/` | `~/.claude/skills/` |
| **Codex** | `your-project/.agents/skills/` | `~/.agents/skills/` |
| **Cursor** | `your-project/.cursor/skills/` | `~/.cursor/skills/` |
| **Trae** | `your-project/.trae/skills/` | `~/.trae/skills/` |
| **Qoder** | `your-project/.qoder/skills/` | `~/.qoder/skills/` |
| **Windsurf** | `your-project/.windsurf/skills/` | `~/.windsurf/skills/` |
| **Cline / Roo Code** | `your-project/.cline/skills/` (or `.roo/skills/`) | `~/.cline/skills/` (or `~/.roo/skills/`) |
| **HBuilderX Uni-Agent** (for `mugsun-ui`) | `your-project/.hbuilderx/uni-agent/skills/` | — |

Need only one capability (for example, multi-dialect migrations or uni-app x UI)? Copy or symlink just the `mugsun-db` / `mugsun-ui` directory.

</details>

### 2. Trigger Naturally — No Commands to Memorize

Once installed, simply state your engineering goal and the assistant loads the right skill automatically:

| What You Say | Skill Activated | What Happens |
| --- | --- | --- |
| "Write a spec first to pin down the ticket API contract and schema changes" | `mugsun-spec` | Confirms scope, permission codes, `R<T>` payloads, and acceptance scenarios before any code is written |
| "Add an encrypted column across all 6 Flyway dialects" | `mugsun-db` | Verifies released hashes and generates synced 6-dialect SQL respecting reserved words & `>= 255` widths |
| "Debug intermittent 401s on login, then fix with TDD" | `mugsun-debug` → `mugsun-tdd` | Reproduces with live evidence (2-round breaker), writes a real failing test first, then implements & hardens |
| "Run health patrol and clear P0 items with dual review" | `mugsun-patrol` + `mugsun-roadmap` | Executes deterministic probes into `PATROL_REPORT.md` and fixes P0s with independent read-only review |
| "Build a dark-mode mobile form page with ms-ui validation" | `mugsun-ui` | Looks up exact APIs in `llms-index.json`, enforces Vapor style isolation 2.0, and runs `ms-ui-doctor` |
| "Write a WeChat & Juejin deep-dive article on our 6-dialect migration benchmarks" | `mugsun-article` | Collects live evidence, exports `@2x` Mermaid diagrams & real browser screenshots, and runs pre-publish privacy/link checks |
| "Code review these commits — can we merge to main?" | `mugsun-audit` | Read-only check against layering, tenant isolation, multi-dialect SQL, and security gates |

### 3. Sample Structured Output (`mugsun-audit`)

Translated below for illustration (the skill itself outputs in Simplified Chinese):

```text
Verdict: merge after changes (reviewed SHA: abc1234..def5678)

Blockers
- B1 src/xxx/Foo.java:42 Cross-tenant query is not wrapped in TenantContext.ignore. Fix: ...

Suggestions
- S1 ...

Optional
- O1 ...

Needs security review: yes / no (reason)
```

## 13-Skill Catalog

Organized by lifecycle stage — every skill works standalone or hands off cleanly to the next stage:

| Stage | Skill | Scope & Guardrails | Example Prompts |
| --- | --- | --- | --- |
| **Plan & Contract** | [mugsun-plan](./mugsun-plan/SKILL.md) | Breaks a request into an executable plan with real verification commands from the target repo; writes zero code until approved | "make a plan", "break this into tasks" |
| **Plan & Contract** | [mugsun-spec](./mugsun-spec/SKILL.md) | Authors and versions a spec (background, scope, `R<T>` API contract, schema delta, acceptance scenarios) before handing off to implementation | "write a spec", "pin down the API contract" |
| **Plan & Contract** | [mugsun-roadmap](./mugsun-roadmap/SKILL.md) | Splits large goals into milestones in a single progress file (`ROADMAP.md` / `PATROL_REPORT.md`) with subagent isolation and dual review | "make a roadmap", "pick up where we left off" |
| **Design & Data** | [mugsun-design](./mugsun-design/SKILL.md) | Designs new `mugsun-boot` modules end-to-end: `BaseEntity`, Mapper, Service, `@SaCheckPermission` Controller + `sys_menu` seeds, tenant/`@DataScope`, and 4-state PC UI | "new module", "add a business table", "design CRUD" |
| **Design & Data** | [mugsun-db](./mugsun-db/SKILL.md) | Same-number 6-dialect Flyway migrations (PostgreSQL, MySQL, Dameng, openGauss, Oracle, SQL Server), reserved-word bans, Oracle empty-string safety, `>= 255` cipher widths, and tenant unique keys | "write a migration", "add a column", "multi-dialect SQL" |
| **Design & Data** | [mugsun-ui](./mugsun-ui/SKILL.md) | `uni-app x` Vapor 5-platform UI development (`ms-ui` 137 core + 9 optional packs): theme/dark tokens, privacy consent gate, zero-dep charts, and `ms-ui-doctor` verification | "build a page with ms-ui", "uni-app x Vapor dark mode" |
| **Build & Debug** | [mugsun-tdd](./mugsun-tdd/SKILL.md) | Strict Red-Green-Refactor discipline: verified failing test before implementation, production-parity Jackson, and PITest 100% / StrykerJS 90% mutation gates on critical classes | "use TDD", "write the test first", "add unit tests" |
| **Build & Debug** | [mugsun-debug](./mugsun-debug/SKILL.md) | Evidence-first root-cause debugging: mock-free reproduction, multi-layer boundary checks, backward tracing, single-hypothesis testing, and a 2-round retry circuit breaker | "debug this", "why is it failing", "find root cause" |
| **Patrol & Ship** | [mugsun-patrol](./mugsun-patrol/SKILL.md) | Ships [`run-patrol.sh`](./mugsun-patrol/scripts/run-patrol.sh) deterministic health radar (backend guards, contracts, frontend static/unit checks, live smoke & menu patrol into `PATROL_REPORT.md`) with bounded P0/P1/P2 repair | "run patrol", "find issues", "clear P0s" |
| **Patrol & Ship** | [mugsun-doc](./mugsun-doc/SKILL.md) | Updates Chinese and English pages on `mugsun.com` in the same commit, verifying config keys/defaults against code plus build and line-width gates | "update docs", "sync English docs" |
| **Patrol & Ship** | [mugsun-article](./mugsun-article/SKILL.md) | Evidence-first technical articles for WeChat, Juejin, Zhihu & VitePress: zero hallucinated metrics, headless Chrome screenshots, `@2x` Mermaid exports, and privacy/link gates | "write a tech article", "publish to WeChat/Juejin" |
| **Patrol & Ship** | [mugsun-audit](./mugsun-audit/SKILL.md) | Read-only 3-tier code review (Blocker / Suggestion / Optional with `file:line` & fix) covering dependency ROI, `@Autowired` multi-constructor safety, tenant isolation, 6-dialect SQL, and clean-comment gates | "code review", "can we merge this" |
| **Patrol & Ship** | [mugsun-commit](./mugsun-commit/SKILL.md) | Writes Conventional Commits, updates `CHANGELOG.md` (`<= 80` chars/line), checks immutable migrations, and enforces full-refspec CI-green pushes | "commit", "write commit message", "update CHANGELOG" |

## Skill Anatomy & Boundaries

<details>
<summary>Inspect the uniform 6-section <code>SKILL.md</code> anatomy (easy to adapt to your own repos)</summary>

Every `SKILL.md` follows a uniform 6-section structure so agents consistently recognize scope, guardrails, and output contracts:

| Section | Purpose |
| --- | --- |
| **触发词 (Triggers)** | Natural-language cues that activate the skill and disambiguate adjacent skills |
| **必问参数 (Required Inputs)** | Prerequisites to confirm before starting (skipped if already clear in context) |
| **默认值** / **默认值与自动化守卫** (Defaults & Gates; `mugsun-db` uses the latter) | Standing engineering conventions, hard invariants, and linked CI guard tests |
| **不适用于 (Out of Scope)** | Explicit boundaries and handoff targets to prevent role drift |
| **步骤 (Steps)** | Ordered, verifiable execution checklist with failure circuit breakers |
| **产出 (Deliverables)** | Concrete artifacts and structured sign-off formats |

</details>

- **Precedence with `AGENTS.md`**: These skills encode cross-repository workflows. Each Mugsun repository's root `AGENTS.md` is more specific and **always wins when the two differ**.
- **Mobile companion skills & AI indexes**: `mugsun-app` ships 7 repo-local skills under `mugsun-app/.agents/skills/` (including Vapor guardrails `mugsun-app-vapor-redlines`, page/CRUD scaffolds, store compliance, and addon management) plus a local MCP server; `mugsun-uniappx-ui` ships `LLM.md` and `web-types.json` for component lookup.
- **Current scope**:
  - Skill bodies are authored in Simplified Chinese; modern AI coding assistants read and execute them reliably whether prompted in English or Chinese.
  - Conventions are tailored to the Mugsun stack (Spring Boot 4, MyBatis-Flex, 6-dialect Flyway, Vue 3 + Element Plus, VitePress 2). Feel free to fork the 6-section pattern for your own stack.

## Mugsun Ecosystem

| Repository | Version | Role |
| --- | --- | --- |
| [mugsun-boot](https://github.com/mugsun/mugsun-boot) | `v1.0.0` | Modular Spring Boot 4 backend (RBAC, multi-tenancy, workflow, analytics, GIS, AI, 6 SQL dialects) |
| [mugsun-pc](https://github.com/mugsun/mugsun-pc) | `v1.0.0` | Vue 3.5 + Vite 7 + Element Plus admin console with dynamic permissions and light/dark themes |
| [mugsun-core](https://github.com/mugsun/mugsun-core) | `v1.0.0` | Maven Central foundation (BOM + zero-Spring core tool + 16 Spring Boot 4 starters) |
| [mugsun-track](https://github.com/mugsun/mugsun-track) | `v1.0.0` | Self-hosted browser analytics SDK (`@mugsun/track-web`: events, Web Vitals, errors & replay) |
| [mugsun-uniappx-ui](https://github.com/mugsun/mugsun-uniappx-ui) | `v1.1.0` | Native uni-app x Vapor UI library for 5 platforms (151 components + 9 scene templates) |
| `mugsun-app` | `v1.0.0` | Cross-platform uni-app x Vapor mobile app starter (12-page shell, 20 hooks, 7 repo skills & local MCP) |
| [mugsun-docs](https://github.com/mugsun/mugsun-docs) | `v1.0.0` | Bilingual documentation site [mugsun.com](https://mugsun.com/en/) & `llms.txt` source |
| **[mugsun-skills](https://github.com/mugsun/mugsun-skills)** | **`v1.0.0`** | **13 Agent Skills for AI coding workflows (planning, design, SQL migrations, Vapor UI, TDD, patrol, articles & review)** |

> ⭐ **100% MIT open source — no paywalls, no encrypted bundles.** If these skills make your AI coding agents sharper and save your team rework, give the repository a **Star** or open an [Issue](https://github.com/mugsun/mugsun-skills/issues) with feedback and ideas.

## Contributing & License

- Before editing a skill, verify every convention against the target repository's current code and `AGENTS.md` — never document unimplemented rules. Read [CONTRIBUTING.md](./CONTRIBUTING.md) ([English](https://github.com/mugsun/.github/blob/main/CONTRIBUTING_EN.md)) before opening a PR, and see [CHANGELOG.md](./CHANGELOG.md) for release history.
- Report security vulnerabilities privately via [SECURITY.md](./SECURITY.md) — never open a public issue.
- Released under the [MIT License](./LICENSE).
