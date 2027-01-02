# 更新日志

本文件记录 `mugsun-skills` 的公开版本变更，遵循 Keep a Changelog 约定。

## [Unreleased]

### 变更

- `mugsun-ui` 技能与参考文档同步至 `ms-ui` 1.1.6（全部 10 个 `ms-*` 包对齐 1.1.6）。

### 新增

- 默认使用 `mugsun-autopilot`。用户只需说出愿望，无需提供工具名、脚本或参数。
  六阶段依次为明确需求、检查并启动环境、全栈实现、真实走查、逐图审查、修复复验。
  每轮重新构建、走查、截图和检查，直至缺陷清零。缺少证据的项目列为未验证。
- 现有 20 套技能，技术栈与工程组各 10 套。Harness v3.0 提供 10 个 MCP 工具和 8 个配方。
- `mugsun_ux_audit_playbook` 返回双端走查步骤、像素阈值、截图矩阵和 12 项原生体验检查。
  PC 审查用 `--interactive`，按路由分开保存截图和报告，仅 `/auth/` 前缀免登录。
  助手逐张查看 PNG，记录检查结果与证据。
- `mugsun_boot_playbook` 返回本地全栈启动、健康检查、冒烟测试与停机清单。
- App 无开发脚本时支持 HBuilderX 发布与本地 Web 预览，按需运行 `npm run verify:native`。
- 启动清单支持自定义端口，自动识别 Boot 状态脚本和 PC 的 `verify:visual`。
- PC 视觉检查命令带上必需的 `--route` 和与 PC 端口一致的 `--base-url`。
- 全部配方新增 `uiCraft` 五态布局约定和 `visualVerify` 视觉复查步骤。
- 新增 AI 助手入口 `AGENTS.md`、`llms.txt` 和中英文快速指令。
- Golden Path 脚手架支持预览、生成和逐文件检查 Boot、PC 与移动端代码。
- PostToolUse 编辑后即时检查。安装时可选 `--with-mcp`、`--with-hooks`。
- SQL 改为词法与语句解析，支持 `--check-file`、方言选择和 JSON 诊断。
- 增加清单路径校验、Node.js 门禁和跨进程集成测试。

## [2.0.0]

### 新增

- 19 套 Agent Skills 分为两个可独立安装的 Claude Code 插件。
  `mugsun-stack` 包含 9 套技术栈技能，`mugsun-engineering` 包含 10 套工程技能。
- 新增 `mugsun-cloud`、`mugsun-core`、`mugsun-pc`、`mugsun-app`、
  `mugsun-uniappx-sdk` 和 `mugsun-track`，分别覆盖微服务、公共库、管理台、
  移动业务、原生插件和浏览器埋点。
- 增加 `plugin.json`、Claude Code 市场清单和 `scripts/install.sh`。
  支持按组、技能和工具选择目标，预演、复制、软链接或清理安装。
- 巡检支持自动识别单仓、Boot、PC 和联检目标。新增 `--single-repo`，
  单独检查 Git 暂存与未暂存差异。报告列出实际范围和未执行项。

### 变更

- **破坏性变更**。技能目录从仓库根迁至 `skills/`，`mugsun-design` 更名为
  `mugsun-boot`。更新旧路径与软链接。安装新版时可用 `--prune-legacy` 清理旧名。
- 入口改用双语描述和分组元数据。详细检查表放入 `references/`，工具放入
  `scripts/`。计划与规格按目标技术栈分派，沿用已确认的范围与验收场景。
- `validate_skills.py` 核对目录、元数据、参考链接、双插件覆盖及日志行宽。
  CI 增加安装脚本语法和安装行为测试，按新路径检查转换器与巡检脚本。
- `convert-new.py` 隔离转换单份未发布的主库 PG 迁移。`--dry-run` 预检五个目标，
  `--strict` 拦截唯一条件丢失和 Oracle 空串默认值等风险。埋点迁移单独同步。
- 巡检增加按钮、跨栈 CDC、扫描和浏览器检查。保留 `--with-ui-check`、
  `--with-pruning`、`--with-audit`、`--require-live` 和跨仓 `--all-repos`。
  失败优先于跳过。修复 Bash 3.2 空参数兼容性，保留审查和独立验收证据。
- UI 更新至 `ms-ui` 1.1.4 基线，补充同意撤回、手势取消和 Android 真机验收。
  测试和审查覆盖异步竞态、窄屏、事务内远程调用、多方言兼容与原生实现证据。
- 官网同步区分提交前工作区检查与提交后日志差分。按 ID 复核截图与上游基线。
  技术稿先验证隐私、事实、链接和资产，再按授权上传素材、发送草稿或发布。

### 修复

- 巡检仅清理带归属标记的旧日志。必查脚本缺失、扫描异常、菜单报告无效或
  指定的浏览器验收无法执行时，报告会列出失败原因。
- 新增主库迁移转换时校验工作区版本冲突，拒绝空白 SQL，回写失败时撤销本次新建文件。
  提交检查区分主库 `V` 六目录与埋点库 `T` 双目录。
- 镜像仅非强制同步 main 和 `v*` 标签，按字面值过滤日志。CI 使用 Python 标准库
  校验脚本语法和技能 YAML 元数据，拒绝重复字段、空白描述与目录名不匹配的技能。

## [1.1.0] - 2026-12-30

### 变更

- 同步 `mugsun-design` 与 `mugsun-ui` 至 `mugsun-core` `1.1.0`（`@ReadOnly` 读写分离）
  及 `mugsun-uniappx-ui` `v1.1.1`（`--ms-color-primary-text` 与 `ms-page` 默认
  `autoTheme`），齐平生态版本总表。
- 强化 `mugsun-patrol` 与 `mugsun-roadmap` 的大规模 E2E 视觉验收与长任务调度纪律：
  - 明确「真交互 E2E 脚本并发采证 + MCP 核心页探索排错」分层原则，沉淀长期回归资产；
  - 强制录屏/批量视觉审片经一次性只读子 Agent 隔离，优先 `ffmpeg` 抽关键帧 PNG，
    禁止循环叠加多段高分/高 FPS 视频拖慢推理；
  - 补充短命 Worker（≤ 15–20 项）、单仓单写隔离与重 CPU 门禁串行互斥约束。
- 补充 `mugsun-debug` 移动端与小程序边界取证步骤：覆盖 `weixin-devtools-mcp`
  自动化采证、`pages.json`/`app.json` 悬空 `usingComponents` 核查、鸿蒙
  `Emulator` `-uiLayout`/`-click` 与 Android 主机 GPU 截屏约定。
- 强化 `mugsun-debug` 第 1 阶段边界观测，补充 `chrome-devtools-mcp`
  多标签隔离取证与亮暗/窄屏仿真步骤；同步 `mugsun-ui` 组件文档链接至
  `mugsun.com`。
- 同步 `mugsun-ui` 技能至 `mugsun-uniappx-ui` `v1.1.0`：
  - 补充 `--ms-color-control-border`、`--ms-color-placeholder` 与
    `--ms-color-danger/success/warning-text` 语义令牌及 `0.5px` 发丝线约定。
  - 更新 `ms-button`、`ms-modal`、`ms-divider`、`ms-overlay`、`ms-form`、
    `ms-card`、`ms-title` 与 `ms-permission-banner` 的 `v1.1.0` 默认值与新属性。
- 升级 `mugsun-doc` 技能为官网与文档站双轨同步及提交驱动防漂移规范
  - 移除「不适用于官网首页」盲区，新增官网写法与文档站写法对照表
  - 增加 `check-upstream-sync.py` 扫描、截图重拍目视核验与基线更新步骤
  - 修正 `check-changelog.py <base_sha>` 参数并补齐 `check-workflows` 门禁
- 同步 `mugsun-app` 工程门禁与生态入口至 `mugsun-skills`：
  - `mugsun-commit` 与 `mugsun-audit` 新增 `mugsun-app` 的
    `npm run check:all` 门禁，禁止提交或放行私有 `manifest.json` `appid`
    与真实 `mp-weixin.appid`。
  - 中英文 `README` 补充 `mugsun-app` 生态条目及仓内 7 套专属技能说明
    （含 `mugsun-app-vapor-redlines`）。

### 新增

- 新增第 13 套技能 `mugsun-article`，规范面向公众号、掘金、知乎与
  VitePress 的实证技术文章创作、无头 Chrome 截图、Mermaid `@2x` 图表与
  发布前隐私门禁，并同步中英文 `README` 至 13 套技能。
- 新增第 12 套技能 `mugsun-ui`，规范 `uni-app x` 蒸汽模式五端接入、
  10 个 `ms-*` 包选型、暗黑与隐私门禁及 `ms-ui-doctor` 体检流程。
- 同步中英文 `README` 技能全景至 12 套并更新 `mugsun-uniappx-ui` 至 `v1.0.4`。

## [1.0.0] - 2026-12-26

### 新增

- 发布 11 套公开 Agent Skills，覆盖 mugsun 全流程研发规范：
  - 规划与契约：`mugsun-plan`、`mugsun-spec`、`mugsun-roadmap`
  - 设计与数据：`mugsun-design`、`mugsun-db`（六方言同号迁移与保留字守卫）
  - 质量与排错：`mugsun-tdd`、`mugsun-debug`、`mugsun-patrol`（附巡检脚本）
  - 文档与交付：`mugsun-doc`、`mugsun-audit`、`mugsun-commit`
- 补齐 `CONTRIBUTING.md`、`SECURITY.md` 与中英文 `README` 文档。
- 提供 GitHub Actions CI：gitleaks 密钥扫描、markdown 链接检查与技能结构校验。
