<div align="center">
  <a href="https://mugsun.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://mugsun.com/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://mugsun.com/logo.svg" />
      <img src="https://mugsun.com/logo.svg" alt="Mugsun" width="220" />
    </picture>
  </a>

  <h1>mugsun-skills</h1>

  <p><strong>面向 AI 编程助手的 13 套 Mugsun 工程化 Agent Skills —— 规划、接口契约、路线图、模块设计、六方言迁移、uni-app x 蒸汽 UI、红绿 TDD、根因排错、健康巡检、代码审查、双语文档、技术文章与规范提交。</strong></p>

  <p>
    <a href="https://github.com/mugsun/mugsun-skills/releases/latest"><img src="https://img.shields.io/github/v/release/mugsun/mugsun-skills?style=flat-square&color=1d84ff" alt="Release" /></a>
    <a href="https://github.com/mugsun/mugsun-skills/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mugsun/mugsun-skills/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
    <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent%20Skills-13%20Skills-7C3AED?style=flat-square" alt="Agent Skills: 13 Skills" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/mugsun/mugsun-skills?style=flat-square&color=2ea44f" alt="License: MIT" /></a>
  </p>

  <p>
    <strong>简体中文</strong> · <a href="./README_EN.md">English</a>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="#30-秒快速上手">快速开始</a> ·
    <a href="#13-套技能全景">技能目录</a> ·
    <a href="https://mugsun.com/">官方文档</a> ·
    <a href="https://gitee.com/mugsun/mugsun-skills">Gitee 镜像</a> ·
    <a href="./CHANGELOG.md">更新日志</a>
  </p>
</div>

---

## 为什么需要工程化技能包

在真实的 Spring Boot 4、Vue 3 与六方言多数据库企业级代码库里，仅靠临时口头提示很容易让 AI 编程助手跳过设计直接写代码、堆叠盲猜补丁、写出空转绿灯测试，或在达梦/Oracle/SQL Server 上踩中保留字与空串陷阱。

`mugsun-skills` 将 Mugsun 团队实战沉淀的研发纪律封装为 **13 套开放标准 [Agent Skills](https://agentskills.io)**，并直接对接仓库内的架构守卫测试、变异测试与 CI 门禁：

| 常见 AI 失手场景 | 仅靠临时提示 | 装上 `mugsun-skills` 之后 |
| --- | --- | --- |
| **需求模糊就动手** | 未对齐范围与权限口径，写完大面积返工 | `mugsun-plan` 与 `mugsun-spec` 先拆清单、锁死 `R<T>` 契约与权限码，确认前不写代码 |
| **多库迁移踩坑** | 漏方言、撞保留字、MySQL 丢 `NOT NULL`、Oracle 炸空串 | `mugsun-db` 强制六方言同号迁移、保留字禁表与口令列宽 `>= 255`，对接 `SqlReservedWordGuardTest` |
| **盲猜修 Bug 与假绿测试** | 连打多层补丁掩盖症状，裸 `ObjectMapper` 与过度 Mock 掩盖序列化缺陷 | `mugsun-debug` 逐层取证 + 连续 2 轮失败停手回退；`mugsun-tdd` 红灯前置 + 生产同构序列化 + 高危变异测试 |
| **审查走过场与隐性回归** | 只给笼统评价，跨租户泄露、UI 暗色/窄屏异常漏网 | `mugsun-patrol` 跑 [`run-patrol.sh`](./mugsun-patrol/scripts/run-patrol.sh) 输出 `PATROL_REPORT.md`；`mugsun-audit` 按三级门禁给 `文件:行号` 改法 |

### 端到端研发闭环

```mermaid
flowchart LR
    PLAN["1. 规划与契约<br/>plan · spec · roadmap"]
    DESIGN["2. 设计与多库迁移<br/>design · db · ui"]
    BUILD["3. 实现与根因排错<br/>tdd · debug"]
    SHIP["4. 巡检、审查、文档与交付<br/>patrol · audit · doc · article · commit"]

    PLAN -->|"确认计划与契约"| DESIGN
    DESIGN -->|"建表与分层骨架"| BUILD
    BUILD -->|"红绿测试与守卫"| SHIP
    SHIP -.->|"P0/P1 · 阻塞项回炉"| BUILD
```

## 30 秒快速上手

每个技能都是一个独立目录，包含一份带 YAML frontmatter 的 `SKILL.md`，兼容 **Antigravity**、**Claude Code**、**Codex**、**Cursor**、**Trae**、**Qoder**、**Windsurf**、**Cline / Roo Code**、**HBuilderX Uni-Agent** 等支持 [Agent Skills](https://agentskills.io) 规范的编程助手。

### 1. 克隆并装入技能目录

```bash
# Gitee 镜像（中国大陆推荐）
git clone https://gitee.com/mugsun/mugsun-skills.git

# GitHub
git clone https://github.com/mugsun/mugsun-skills.git

# 方式 A（macOS / Linux）：复制到项目技能目录（以 Claude Code 为例）
mkdir -p your-project/.claude/skills
cp -r mugsun-skills/mugsun-* your-project/.claude/skills/

# 方式 B（macOS / Linux）：软链接安装（后续在 mugsun-skills 中 git pull 即可自动更新）
mkdir -p your-project/.claude/skills
for d in "$(pwd)"/mugsun-skills/mugsun-*; do
  ln -sfn "$d" your-project/.claude/skills/"$(basename "$d")"
done
```

Windows PowerShell 安装命令（按需将 `.claude\skills` 替换为下方目标 AI 工具目录）：

```powershell
git clone https://gitee.com/mugsun/mugsun-skills.git
New-Item -ItemType Directory -Force -Path "your-project\.claude\skills" | Out-Null
Get-ChildItem -Directory "mugsun-skills\mugsun-*" | ForEach-Object {
  Copy-Item -Recurse -Force $_.FullName -Destination "your-project\.claude\skills\"
}
```

<details>
<summary>各 AI 编程助手的技能目录对照（按需替换上述目标路径，也可只装单个技能）</summary>

| 编程助手 | 项目级技能目录 | 全局用户级技能目录 |
| --- | --- | --- |
| **Antigravity** | `your-project/.agents/skills/` | `~/.gemini/antigravity/skills/` |
| **Claude Code** | `your-project/.claude/skills/` | `~/.claude/skills/` |
| **Codex** | `your-project/.agents/skills/` | `~/.agents/skills/` |
| **Cursor** | `your-project/.cursor/skills/` | `~/.cursor/skills/` |
| **Trae** | `your-project/.trae/skills/` | `~/.trae/skills/` |
| **Qoder** | `your-project/.qoder/skills/` | `~/.qoder/skills/` |
| **Windsurf** | `your-project/.windsurf/skills/` | `~/.windsurf/skills/` |
| **Cline / Roo Code** | `your-project/.cline/skills/`（或 `.roo/skills/`） | `~/.cline/skills/`（或 `~/.roo/skills/`） |
| **HBuilderX Uni-Agent**（`mugsun-ui` 适用） | `your-project/.hbuilderx/uni-agent/skills/` | — |

仅需要其中某一项能力（例如只需要多库迁移规范或 uni-app x 组件规范）时，只复制或链接 `mugsun-db` / `mugsun-ui` 单个目录即可。

</details>

### 2. 用自然语言直接触发

装好后无需记忆任何斜杠命令，按日常协作方式提出诉求，助手会自动匹配并遵循对应技能流程：

| 你对助手说的话 | 自动命中的技能 | 助手会做什么 |
| --- | --- | --- |
| 「先写规格，把工单模块的接口契约和表变更定下来」 | `mugsun-spec` | 确认背景/范围/权限码/`R<T>` 契约/验收场景，未确认前不写代码 |
| 「给业务表加一列密文字段，同步六方言 Flyway 迁移」 | `mugsun-db` | 核对已发布哈希，生成 6 方言同号 SQL，严守保留字与 `>= 255` 列宽 |
| 「登录接口偶发 401，先查根因再用 TDD 根治」 | `mugsun-debug` → `mugsun-tdd` | 逐层取证证实根因（2 轮刹车），先跑出真实红灯测试再实现与加固 |
| 「跑一轮健康巡检，帮我把 P0 项按双审闭环清掉」 | `mugsun-patrol` + `mugsun-roadmap` | 执行确定性探针更新 `PATROL_REPORT.md`，逐项修复并过独立只读双审 |
| 「用 ms-ui 写一个支持暗黑模式和表单校验的移动端录入页」 | `mugsun-ui` | 查 `llms-index.json` 精准选型，严守蒸汽样式隔离 2.0 与 `ms-ui-doctor` 体检 |
| 「把这次六方言多库压测写成公众号和掘金技术文章」 | `mugsun-article` | 采集一手实测数据、导出 `@2x` Mermaid 架构图与真页面截图，输出多平台成品 |
| 「审一下这批提交能不能合入 main」 | `mugsun-audit` | 只读核查分层、租户、多库与安全门禁，输出分级审查报告 |

### 3. 真实输出示例（`mugsun-audit`）

```text
结论：改后合（审查 SHA：abc1234..def5678）

阻塞
- B1 src/xxx/Foo.java:42 跨租户查询未包在 TenantContext.ignore 内。改法：……

建议
- S1 ……

可选
- O1 ……

需要安全审查：是 / 否（原因）
```

## 13 套技能全景

按研发交付阶段划分，全部 13 套技能均可独立使用，也可顺着上下游交棒衔接：

| 阶段 | 技能 | 核心能力与硬门禁 | 常见触发词 |
| --- | --- | --- | --- |
| **规划与契约** | [mugsun-plan](./mugsun-plan/SKILL.md) | 将一句话需求拆成可执行任务清单，每步落到目标仓真实命令验证，确认前不写代码 | 「先列个计划」「拆任务」「plan 一下」 |
| **规划与契约** | [mugsun-spec](./mugsun-spec/SKILL.md) | 先写规格文档（背景、范围、`R<T>` 接口契约、数据变更、验收场景）并版本留痕，确认后交棒实施 | 「先写规格」「定接口契约」「spec 一下」 |
| **规划与契约** | [mugsun-roadmap](./mugsun-roadmap/SKILL.md) | 将大目标拆为里程碑并维护单份进度表（`ROADMAP.md` / `PATROL_REPORT.md`），支持子 Agent 隔离与独立双审 | 「做路线图」「接着上次的进度」「按清单逐个清」 |
| **设计与数据** | [mugsun-design](./mugsun-design/SKILL.md) | 设计 `mugsun-boot` 新业务模块：实体（`BaseEntity`）、Mapper、Service、Controller 权限与 `sys_menu` 种子、租户/`@DataScope` 与 PC 四态页 | 「新建模块」「加一张业务表」「设计 CRUD」 |
| **设计与数据** | [mugsun-db](./mugsun-db/SKILL.md) | Flyway 六方言同号迁移（PostgreSQL/MySQL/达梦/openGauss/Oracle/SQL Server）、保留字禁表、Oracle 空串铁律、列宽 `>= 255` 与租户内唯一键 | 「写迁移」「加一列」「唯一键怎么定」「多库方言」 |
| **设计与数据** | [mugsun-ui](./mugsun-ui/SKILL.md) | `uni-app x` 蒸汽模式五端开发（`ms-ui` 137 核心 + 9 个按需扩展包）：暗黑/品牌令牌、隐私前置门禁、零依赖图表与 `ms-ui-doctor` 体检 | 「用 ms-ui 写页面」「uni-app x 组件」「蒸汽模式暗黑」 |
| **实现与排错** | [mugsun-tdd](./mugsun-tdd/SKILL.md) | 严格红-绿-重构纪律：先见真实失败红灯再实现，禁用裸 `ObjectMapper`，高危核心类补 PITest 100% / StrykerJS 90% 变异测试 | 「用 TDD」「先写测试再改」「别写空转绿灯测试」 |
| **实现与排错** | [mugsun-debug](./mugsun-debug/SKILL.md) | 证据优先的根因排错：无 Mock 复现 → 多层边界观测 → 逆向溯源 → 单假设验证 → 连续 2 轮失败停手回退，证根因后转 TDD 焊守卫 | 「排查」「为什么报错」「修这个 bug」「白屏」 |
| **巡检与交付** | [mugsun-patrol](./mugsun-patrol/SKILL.md) | 附带 [`run-patrol.sh`](./mugsun-patrol/scripts/run-patrol.sh) 确定性体检雷达（后端守卫 + 契约 + 前端静态/单测 + 在线冒烟/全菜单巡检），输出 `PATROL_REPORT.md` 并按 P0/P1/P2 有界修复 | 「巡检」「体检」「自己找问题」「自动清 P0」 |
| **巡检与交付** | [mugsun-doc](./mugsun-doc/SKILL.md) | 同步更新文档站 `mugsun.com` 的中英文页面，回源核对配置名与默认值，校验段宽与构建链接 | 「更新文档」「补一页文档」「同步英文文档」 |
| **巡检与交付** | [mugsun-article](./mugsun-article/SKILL.md) | 实证先行创作技术文章并适配公众号、掘金、知乎与 VitePress：零幻觉数据、无头 Chrome 真页面截图、`mmdc` `@2x` 架构图与隐私门禁 | 「写篇技术文章」「写公众号」「写掘金」「发博客」 |
| **巡检与交付** | [mugsun-audit](./mugsun-audit/SKILL.md) | 只读三级代码审查（阻塞 / 建议 / 可选，带 `文件:行号` 与改法），覆盖依赖分水岭、多构造器 `@Autowired`、跨租户、六方言与注释洁净门禁 | 「审一下」「code review」「能不能合」 |
| **巡检与交付** | [mugsun-commit](./mugsun-commit/SKILL.md) | 编写 Conventional Commits（中文主题 ≤ 50 字无 emoji）、同步更新 `CHANGELOG.md`（≤ 80 字）、校验已发布迁移与全 refspec 安全推送 | 「提交」「写提交信息」「更新 CHANGELOG」 |

## 技能结构与使用边界

<details>
<summary>展开查看 <code>SKILL.md</code> 统一的六段式结构（方便团队复刻到自有仓库）</summary>

每份 `SKILL.md` 采用统一的六段结构，确保 AI 助手在任意上下文下都能稳定读取边界与交付格式：

| 小节 | 作用 |
| --- | --- |
| **触发词** | 列出自然语言命中条件与相邻技能的区分口径 |
| **必问参数** | 动手前必须补齐的硬前提，信息已明则直接开工 |
| **默认值**（`mugsun-db` 为**默认值与自动化守卫**） | 团队默认工程纪律、硬门禁与对应 CI 守卫测试 |
| **不适用于** | 清晰划定越界边界与交棒目标技能，避免角色串岗 |
| **步骤** | 可验证的顺序执行清单与失败刹车条件 |
| **产出** | 明确的交付物清单与结构化验收格式 |

</details>

- **与仓库 `AGENTS.md` 的优先级**：本仓库沉淀跨仓库通用研发流程；每个 Mugsun 仓库根目录的 `AGENTS.md` 写有更细的本仓约定，**两者不一致时一律以目标仓库的 `AGENTS.md` 和源码为准**。
- **移动端跨仓配套技能**：`mugsun-app` 随仓提供 7 套专属业务技能（`mugsun-app/.agents/skills/`，含蒸汽硬红线 `mugsun-app-vapor-redlines`、页面/CRUD 脚手架、上架合规与扩展包管理）及本地 MCP 工具；`mugsun-uniappx-ui` 随仓提供 `LLM.md` 与 `web-types.json` 供组件选型查阅。
- **当前适用边界**：
  - 技能正文目前仅提供简体中文版本（主流 AI 编程助手在中文或英文对话下均可准确读取并执行）。
  - 技能内容紧贴 Mugsun 技术栈（Spring Boot 4、MyBatis-Flex、六方言 Flyway、Vue 3 + Element Plus、VitePress 2）；若用于其他团队项目，可参考六段式模板按需裁剪。

## Mugsun 开源生态

| 仓库 | 版本 | 定位 |
| --- | --- | --- |
| [mugsun-boot](https://github.com/mugsun/mugsun-boot) | `v1.0.0` | Spring Boot 4 模块化后端（权限、多租户、工作流、埋点、GIS、AI，六库方言） |
| [mugsun-pc](https://github.com/mugsun/mugsun-pc) | `v1.0.0` | Vue 3.5 + Vite 7 + Element Plus 管理后台，动态菜单权限与亮暗双主题 |
| [mugsun-core](https://github.com/mugsun/mugsun-core) | `v1.0.0` | Maven Central 公共基座（BOM + 零 Spring 工具包 + 16 个 Spring Boot 4 Starter） |
| [mugsun-track](https://github.com/mugsun/mugsun-track) | `v1.0.0` | 自托管浏览器埋点 SDK（`@mugsun/track-web`，行为、Web Vitals、错误与会话回放） |
| [mugsun-uniappx-ui](https://github.com/mugsun/mugsun-uniappx-ui) | `v1.1.0` | 原生 uni-app x 蒸汽模式五端 UI 组件库（151 个组件 + 9 套场景模板） |
| `mugsun-app` | `v1.0.0` | uni-app x 蒸汽模式五端移动应用基座（12 页骨架、20 个业务 Hooks、7 套仓内技能与本地 MCP） |
| [mugsun-docs](https://github.com/mugsun/mugsun-docs) | `v1.0.0` | 双语文档站 [mugsun.com](https://mugsun.com/) 与 `llms.txt` 源码 |
| **[mugsun-skills](https://github.com/mugsun/mugsun-skills)** | **`v1.0.0`** | **13 套 Agent Skills 工程化协作技能包（规划、设计、多库迁移、蒸汽 UI、TDD、巡检、文章与审查）** |

> ⭐ **100% MIT 开源，无加密包、无商业墙。** 如果这套工程化技能包让你的 AI 编程助手更稳、更少返工，欢迎点亮右上角的 **Star**，或在 [Issues](https://github.com/mugsun/mugsun-skills/issues) 分享改进建议。

## 参与贡献与许可

- 修改技能前请核对目标仓库的最新代码与 `AGENTS.md`，避免写入代码里尚未落地的约定；提交前请阅读[贡献指南](./CONTRIBUTING.md)，查看变更历史请见 [CHANGELOG.md](./CHANGELOG.md)。
- 安全漏洞请按 [SECURITY.md](./SECURITY.md) 私下报告，切勿开启公开 Issue。
- 本项目采用 [MIT](./LICENSE) 协议开源。
