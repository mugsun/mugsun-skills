<div align="center">
  <a href="https://mugsun.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://mugsun.com/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://mugsun.com/logo.svg" />
      <img src="https://mugsun.com/logo.svg" alt="Mugsun" width="220" />
    </picture>
  </a>

  <h1>mugsun-skills</h1>

  <p><strong>v2.0.0 · 19 套 Agent Skills，覆盖 Mugsun 技术栈与日常工程流程。</strong></p>

  <p>
    <a href="https://github.com/mugsun/mugsun-skills/releases/latest"><img src="https://img.shields.io/github/v/release/mugsun/mugsun-skills?style=flat-square&color=1d84ff" alt="Release" /></a>
    <a href="https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mugsun/mugsun-skills/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
    <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent%20Skills-19%20Skills-7C3AED?style=flat-square" alt="Agent Skills: 19 Skills" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/mugsun/mugsun-skills?style=flat-square&color=2ea44f" alt="License: MIT" /></a>
  </p>

  <p>
    <strong>简体中文</strong> · <a href="./README_EN.md">English</a>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="#安装">安装</a> ·
    <a href="#技能目录">技能目录</a> ·
    <a href="https://mugsun.com/">官方文档</a> ·
    <a href="https://gitee.com/mugsun/mugsun-skills">Gitee 镜像</a> ·
    <a href="./CHANGELOG.md">更新日志</a>
  </p>
</div>

## 安装

先按任务选组。**mugsun-stack** 的 9 套技能负责具体技术实现，**mugsun-engineering** 的 10 套技能负责从计划到交付的工程流程。三种安装方式任选一种。

例如，想给工单列表增加导出功能，可以先说「只写导出规格，列出权限、数据范围和验收场景」。`mugsun-spec` 会先写契约。开始实施时，单体接口交给 `mugsun-boot`，管理台按钮交给 `mugsun-pc`。

### 1. npx skills

在目标项目根目录运行，按提示选择助手与技能。

```sh
npx skills add mugsun/mugsun-skills
```

### 2. Claude Code

先添加[插件市场](./.claude-plugin/marketplace.json)，再选择需要的插件安装。两组可以独立使用。

```sh
claude plugin marketplace add mugsun/mugsun-skills
claude plugin install mugsun-stack@mugsun-skills
claude plugin install mugsun-engineering@mugsun-skills
```

### 3. 从本地仓库安装

在目标项目之外克隆仓库。把 `project` 改成已有项目的绝对路径。以下示例先预览，再为 Codex 复制 10 套工程技能。

```sh
git clone https://github.com/mugsun/mugsun-skills.git
cd mugsun-skills
project="/path/to/your-project"
./scripts/install.sh --list
./scripts/install.sh --project "$project" --group engineering --tool codex --dry-run
./scripts/install.sh --project "$project" --group engineering --tool codex
```

下列命令分别演示为 Claude Code 链接技术栈技能、给两个工具安装单项技能，以及预览清理范围。

```sh
./scripts/install.sh --project "$project" --group stack --tool claude --symlink
./scripts/install.sh --project "$project" --skill mugsun-db --tool codex --tool cursor
./scripts/install.sh --project "$project" --group engineering --tool codex --clean --dry-run
```

- [安装脚本](./scripts/install.sh) 默认复制全部技能到项目的 `.agents/skills/`。可用 `--group stack|engineering|all` 筛选，`--skill` 和 `--tool` 可重复。
- Codex 和 Antigravity 共用 `.agents/skills/`，Claude Code 使用 `.claude/skills/`。HBuilderX 使用 `.hbuilderx/uni-agent/skills/`。其他工具见 `./scripts/install.sh --help`，自定义技能目录用 `--target DIR`。
- 复制安装更新时重跑原命令。使用 `--symlink` 时保留源码目录，更新源码即可。重装会替换同名技能，请先备份本地修改。
- `--clean` 删除所选的已安装技能，遇到软链接只移除链接。先用 `--dry-run` 检查目标，确认后去掉该选项执行。

## 给 AI 助手的 30 秒指令

> 先读 [AGENTS.md](./AGENTS.md) 和 [llms.txt](./llms.txt)。用 Node 22.15+
> 启动 `node mcp/mugsun-mcp-server.mjs`，把三仓所在目录的绝对路径作为
> `workspaceRoot` 传给 `mugsun_inspect_workspace` 和 `mugsun_boot_playbook`。
> 解决阻塞项后按清单预检端口，依次启动 PostgreSQL、Redis、Boot、PC 和 App H5。
> 核对契约，选配方并预览脚手架。按 `uiCraft` 实现五态，逐文件检查并执行
> `visualVerify`。把实际页面路径作为 `route` 传给启动清单，按 `visualChecks` 验证 PC 页面。
> 提交截图和实测结果，最后按清单仅停止本次启动的服务。

## Harness v3.0

[统一 MCP 服务](./mcp/mugsun-mcp-server.mjs) 通过 stdio 提供 9 个工具。启动清单只返回 JSON，执行命令由调用方控制。

1. 用 `mugsun_inspect_workspace` 确认项目，再用 `mugsun_list_recipes`、`mugsun_get_recipe` 从 [8 个配方](./mcp/recipes.mjs) 中选取场景。
2. 按需用 `mugsun_inspect_boot_contracts`、`mugsun_inspect_pc_catalog`、`mugsun_inspect_ui_component` 核对迁移版本、图标和组件契约。
3. 用 `mugsun_scaffold_feature` 或 [脚手架 CLI](./scripts/mugsun-scaffold.mjs) 预览 Boot、PC 和移动端文件。复核后把 `--dry-run` 换成 `--apply` 才会写入。逐个文件运行 `mugsun_check_file`。

```sh
./scripts/install.sh --project "$project" --group stack --with-mcp --with-hooks --dry-run
node scripts/mugsun-scaffold.mjs --list-recipes
node scripts/mugsun-scaffold.mjs --name purchase-order --out "$project" --dry-run --json
node scripts/post-edit-guard.mjs --file "$project/s1.vue" --strict
python3 -IBS skills/mugsun-db/scripts/convert-new.py --check-file "$project/s1.sql" --dialect auto --json
```

安装选项可单独使用。去掉安装命令中的 `--dry-run` 会合并项目的 `.mcp.json` 和 `.claude/hooks.json`，请保留本仓库目录。将示例文件名换为实际文件。[编辑后检查](./hooks/hooks.json) 只检查刚写入的文件，默认仅提示，`--strict` 遇到问题返回 1。

[SQL 词法与语句解析器](./skills/mugsun-db/scripts/convert-new.py) 无需 Git，能跳过注释和美元引号块，检查保留字、软删除唯一索引和 Oracle 空串。自动按迁移目录选择方言，也可指定 `pg|mysql|dm|oracle|sqlserver|opengauss`。上例只用标准库，普通 Python 环境可选装 `sqlglot`。

## 从 v1 迁移到 v2

所有技能已迁入 [`skills/`](./skills/)。把旧脚本路径改为 `skills/<name>/scripts/…`，把旧软链接重新指向 `skills/` 下的新目录。单体后端技能 `mugsun-design` 更名为 `mugsun-boot`，请同步更新提示词与项目规则。

```sh
./scripts/install.sh --project "$project" --tool codex --skill mugsun-boot --prune-legacy --dry-run
./scripts/install.sh --project "$project" --tool codex --skill mugsun-boot --prune-legacy
```

在原安装位置执行，按需替换 `--tool` 或使用 `--target`。上例仅安装新版单体技能，再清理旧名。若要同时刷新整套技能，去掉 `--skill mugsun-boot`。常规安装和 `--clean` 都会保留旧名，只有 `--prune-legacy` 才会清理它。

## 技能目录

### mugsun-stack · 9 套技术栈技能

| 技能 | 示例任务 | 交付范围 |
| --- | --- | --- |
| [mugsun-boot](./skills/mugsun-boot/SKILL.md) | 给单体增加工单模块 | 实体、接口、租户隔离、权限与守卫测试 |
| [mugsun-db](./skills/mugsun-db/SKILL.md) | 为业务表增加唯一约束 | Flyway 主库 V 系列六方言与埋点库 T 系列双方言迁移 |
| [mugsun-cloud](./skills/mugsun-cloud/SKILL.md) | 接入跨服务查询 | Cell 服务、网关与 Spring 7 接口契约 |
| [mugsun-core](./skills/mugsun-core/SKILL.md) | 维护公共 Java 构件 | BOM、工具包、Spring Boot 4 Starter 与 Javadoc |
| [mugsun-pc](./skills/mugsun-pc/SKILL.md) | 为管理台增加列表和按钮 | Vue 3.5、Element Plus、路由及按钮权限 |
| [mugsun-ui](./skills/mugsun-ui/SKILL.md) | 给移动表单适配亮暗主题 | 在 uni-app x Vapor 宿主中选用 ms-ui 组件、令牌和表单校验 |
| [mugsun-app](./skills/mugsun-app/SKILL.md) | 在业务页调用已有扫码能力 | 应用路由、业务适配器、仓内技能和本地 MCP |
| [mugsun-uniappx-sdk](./skills/mugsun-uniappx-sdk/SKILL.md) | 为扫码增加原生平台实现 | UTS 插件、五端接口快照与设备验证 |
| [mugsun-track](./skills/mugsun-track/SKILL.md) | 记录浏览器点击事件 | 前端 SDK 采集、同意与撤回、脱敏和回放 |

### mugsun-engineering · 10 套工程技能

| 技能 | 示例任务 | 交付范围 |
| --- | --- | --- |
| [mugsun-plan](./skills/mugsun-plan/SKILL.md) | 这次怎么拆任务 | 范围、依赖、逐步验证与完成标志 |
| [mugsun-spec](./skills/mugsun-spec/SKILL.md) | 先把导出契约写清楚 | 接口、数据规则、权限与编号验收场景 |
| [mugsun-roadmap](./skills/mugsun-roadmap/SKILL.md) | 接着上次的里程碑做 | 核对进度、阻塞条件和下一项并写回路线图 |
| [mugsun-tdd](./skills/mugsun-tdd/SKILL.md) | 为已定位的缺陷补回归 | 失败断言、最小修复和重构后的复跑结果 |
| [mugsun-debug](./skills/mugsun-debug/SKILL.md) | 定位偶发的登录失败 | 最短复现路径、首次异常位置与根因证据 |
| [mugsun-patrol](./skills/mugsun-patrol/SKILL.md) | 巡检这个项目 | 按目标执行探针，生成含优先级和跳过项的巡检报告 |
| [mugsun-audit](./skills/mugsun-audit/SKILL.md) | 只读审查这次改动 | 文件行号、阻塞项、验证缺口与合并建议 |
| [mugsun-doc](./skills/mugsun-doc/SKILL.md) | 把官网指南同步到英文版 | 双语页面、导航、截图 ID 与上游基线核验 |
| [mugsun-article](./skills/mugsun-article/SKILL.md) | 把压测写成技术文章 | 有证据的主稿、按需渠道副本与外发前检查 |
| [mugsun-commit](./skills/mugsun-commit/SKILL.md) | 只提交到本地 | 暂存范围、变更日志、提交信息与独立的推送授权 |

## 按需加载与来源边界

技能按渐进式披露（progressive disclosure）组织。助手先按双语描述选技能，再读 `SKILL.md` 的入口流程。需要具体规则时才打开同目录的 `references/`。有自动化步骤的技能把工具放在 `scripts/`，安装时保留整个技能目录。

- [迁移转换器](./skills/mugsun-db/scripts/convert-new.py) 可用 `--dry-run` 预检单份未发布的主库迁移。埋点库迁移独立编号，手工对齐 PG 与 MySQL。
- [巡检脚本](./skills/mugsun-patrol/scripts/run-patrol.sh) 需要 Bash、Node.js 和 Git。`--single-repo` 只检查 Git 暂存和未暂存差异。使用源码或软链接时，把 `MUGSUN_ROOT` 指向目标项目。完整联检所需的环境见[探针说明](./skills/mugsun-patrol/references/probes.md)。

### 哪个仓库说了算（SSOT）

优先核对目标仓的 `AGENTS.md`、源码、依赖版本和测试。技能包提供使用入口，各项目维护自己的实现和规则。

| 权威来源 | 使用边界 |
| --- | --- |
| [mugsun-uniappx-ui](https://github.com/mugsun/mugsun-uniappx-ui) | 维护组件、类型、示例与发布。宿主用 `mugsun-ui` 选组件，按已安装版本的 `web-types.json` 和类型定义核实接口。 |
| `mugsun-app` | 应用仓维护业务页面、适配器、MCP 和 7 套 `mugsun-app-*` 技能。本仓只提供不带后缀的入口，安装与清理均保留应用专属技能。 |
| [mugsun-core](https://github.com/mugsun/mugsun-core) | 公共库仓维护 BOM、工具包和 Starter 的真实 API 与版本。单体业务属于 [mugsun-boot](https://github.com/mugsun/mugsun-boot)，脚手架选项以 `mugsun-start` 的目录为准。 |

管理台与浏览器埋点分别见 [mugsun-pc](https://github.com/mugsun/mugsun-pc) 和 [mugsun-track](https://github.com/mugsun/mugsun-track)。官网与双语文档由 [mugsun-docs](https://github.com/mugsun/mugsun-docs) 维护。

## 参与贡献与许可

请先阅读[贡献指南](./CONTRIBUTING.md)，按[更新日志](./CHANGELOG.md)记录用户可见变更。安全问题请按[安全政策](./SECURITY.md)私下报告。本项目采用 [MIT](./LICENSE) 许可。
