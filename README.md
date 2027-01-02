<div align="center">
  <a href="https://mugsun.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://mugsun.com/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://mugsun.com/logo.svg" />
      <img src="https://mugsun.com/logo.svg" alt="Mugsun" width="220" />
    </picture>
  </a>

  <h1>mugsun-skills</h1>

  <p><strong>AI 编程用户强烈推荐，传统开发完全可选、不强绑。</strong></p>
  <p>20 套技能（1 个默认入口 <code>mugsun-autopilot</code> + 19 个专项技能）·
    10 个本地 MCP 工具 · 8 套场景开发配方</p>

  <p>
    <a href="https://github.com/mugsun/mugsun-skills/releases/latest"><img src="https://img.shields.io/github/v/release/mugsun/mugsun-skills?style=flat-square&color=1d84ff" alt="Release" /></a>
    <a href="https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mugsun/mugsun-skills/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
    <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent%20Skills-20%20Skills-7C3AED?style=flat-square" alt="Agent Skills: 20 Skills" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/mugsun/mugsun-skills?style=flat-square&color=2ea44f" alt="License: MIT" /></a>
  </p>

  <p>
    <strong>简体中文</strong> · <a href="./README_EN.md">English</a>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="#安装">安装</a> ·
    <a href="#技能目录">技能目录</a> ·
    <a href="https://start.mugsun.com">创建项目</a> ·
    <a href="https://mugsun.com/">官方文档</a> ·
    <a href="https://gitee.com/mugsun/mugsun-skills">Gitee 镜像</a> ·
    <a href="./CHANGELOG.md">更新日志</a>
  </p>
</div>

## 直接说你想做什么

第一次用，完成 **L1** 就能先看方案。还没有项目？可以从
[Mugsun Start](https://start.mugsun.com) 创建项目，再用 AI 编程助手打开项目目录。

### L1 加载技能

在项目根目录打开终端，运行以下命令，按提示选择你的助手和默认入口
[mugsun-autopilot](./skills/mugsun-autopilot/SKILL.md)。

```sh
npx skills add mugsun/mugsun-skills
```

然后把这句话发给助手，无需配置 MCP 或数据库。

> 帮我规划采购单审批，说明谁能提交、谁能审批，以及手机和后台分别怎么操作。先只给方案，不修改文件，不启动服务。

### L2 接入本地 MCP

想让助手检查项目或预览文件，先准备 Node.js 22.15+。按[本地安装步骤](#3-从本地仓库安装)
用 `--with-mcp` 接入 10 个本地工具。GitHub 访问不便时，可从
[Gitee 镜像](https://gitee.com/mugsun/mugsun-skills) 克隆本仓库。

[8 套配方](./mcp/recipes.mjs) 分别提供场景开发指引和检查要点，共用一套增删改查（CRUD）骨架预览。
审批权限、状态流转和页面接入等业务细节仍需在项目中实现。

### L3 完整三端交付

确认方案并决定开始开发后，让助手接入后端（mugsun-boot）、管理后台（mugsun-pc）和手机应用（mugsun-app）。
完整环境需要 JDK 25、Maven、Node.js 22.15+、pnpm 和本地 Docker。
部分 App 项目还需要 HBuilderX 和 Python 3。

告诉助手可以修改哪些项目、启动哪些服务。助手按下面的流程工作，遇到需要你决定的业务问题时会直接询问。

1. **理清需求**。明确谁能提交、审批和查看记录，画出两端的操作路径，考虑正常、无数据、加载中、出错和离线时的体验。
2. **准备环境**。助手自行检查并启动本地服务，确认每个服务都能用。
3. **完成功能**。接通后台、管理页面和手机应用，核对权限、文案与数据，运行构建和测试。
4. **按用户的方式走一遍**。在真实浏览器、手机网页和模拟器或真机上切换标签、搜索、筛选、空表提交、输错再改、保存重开、滚到底部并返回。切换明暗、中英文和品牌，找出多余步骤。
5. **逐张看图**。检查电脑 1440×900、手机 390×844 和 354×760 下的每张截图，对照 12 项原生体验标准复查。另用真机检查手势、动效和触感。
6. **修好再验**。修复后重新构建、走查、截图和复查。助手附上实测结果和截图，单独说明剩余问题和尚未验证的部分。

完整验证需要助手能访问所选项目、运行本地服务、操作浏览器和设备并查看截图。

## 安装

首次使用建议安装 **mugsun-stack**，含默认助手和技术栈技能，共 10 套。**mugsun-engineering** 另有 10 套工程技能，覆盖计划到交付。三种安装方式任选一种。

### 1. npx skills

已在 L1 运行过下面的命令就无需重复。首次安装时，在目标项目根目录运行，按提示选择助手与技能。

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

在目标项目之外克隆仓库。把 `project` 改成已有项目的绝对路径。以下示例先预览，再为 Codex 复制含默认助手的 10 套技术栈技能。

```sh
git clone https://github.com/mugsun/mugsun-skills.git
cd mugsun-skills
project="/path/to/your-project"
./scripts/install.sh --list
./scripts/install.sh --project "$project" --group stack --tool codex --with-mcp --dry-run
./scripts/install.sh --project "$project" --group stack --tool codex --with-mcp
```

复制技能时，`--with-mcp` 会把服务入口写入项目的 `.mcp.json`。保留本仓库。如果客户端只加载技能，请在客户端接入同一个本地服务。助手也可以用 Node.js 22.15+ 从本仓库运行 `node mcp/mugsun-mcp-server.mjs`。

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

## Harness v3.0

[统一 MCP 服务](./mcp/mugsun-mcp-server.mjs) 通过 stdio 提供 10 个 MCP 工具。
助手按 [AGENTS.md](./AGENTS.md) 和 [llms.txt](./llms.txt) 启动服务并执行清单。
`mugsun_boot_playbook` 和 `mugsun_ux_audit_playbook` 只返回 JSON 计划。

1. 用 `mugsun_inspect_workspace` 确认项目，再用 `mugsun_list_recipes` 和
   `mugsun_get_recipe` 从 [8 套场景开发配方](./mcp/recipes.mjs) 中选择合适的指引。
2. 按需用 `mugsun_inspect_boot_contracts`、`mugsun_inspect_pc_catalog`、`mugsun_inspect_ui_component` 核对迁移版本、图标和组件契约。
3. 用 `mugsun_scaffold_feature` 或 [脚手架 CLI](./scripts/mugsun-scaffold.mjs) 预览 Boot、PC 和移动端文件。复核后把 `--dry-run` 换成 `--apply` 才会写入。逐个文件运行 `mugsun_check_file`。
4. 按实际页面分别传入 `target` 和 `routes`，执行[体验审查清单](./mcp/ux-audit-playbook.mjs)。在各自目录执行完整的 `commandLine`。PC 的 `pnpm run verify:visual` 带页面路径、本地地址和 `--interactive`，App 运行 `npm run verify:native`。逐张检查明暗主题与中英文组合下的 PNG。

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

### mugsun-stack · 10 套技术栈技能

| 技能 | 示例任务 | 交付范围 |
| --- | --- | --- |
| [mugsun-autopilot](./skills/mugsun-autopilot/SKILL.md) | 帮我做个采购单审批 | 默认从一句话开始，完成开发、双端走查、逐图审查和修复复验 |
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
