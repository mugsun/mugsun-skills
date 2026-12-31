# 更新日志

本文件记录 `mugsun-skills` 的公开版本变更，遵循 Keep a Changelog 约定。

## [Unreleased]

### 变更

- 升级 `mugsun-patrol`、`mugsun-audit`、`mugsun-tdd` 与 `mugsun-spec`：
  - `run-patrol.sh` 探针 3 自动接入 `check-wild-buttons-ast`、跨栈 CDC 与
    SAST，新增 `--with-ui-check`、`--with-pruning`、`--with-audit` 及
    `--require-live`（fail-closed 禁降级跳过）；
  - 下沉生成者/独立验收者分离、单根路由页、`tableKey` 后端正则、零硬编码
    HEX 与 Playwright 反脆弱/小批量切片纪律。
- 复盘 Android 16 真机 P0 崩溃与 49 项回归契约，升级四套核心技能：
  - `mugsun-ui`：纠正 `==` 适用边界（禁混比键名/序号），补齐 `:style` 恒返
    `{}`、Android 禁脚本 `transform` 叠 CSS 过渡、`@touchcancel` 必配对、
    `354px` 窄屏与进离页崩溃日志实证；
  - `mugsun-audit`：新增状态机异步 `seq`/快照锁、`@touchcancel`、正则
    `lastIndex`、脱敏与蒸汽防闪退阻塞门禁，并将窄屏下探至 `354px` 与全仓横扫；
  - `mugsun-tdd` / `mugsun-patrol`：新增对抗式边界四类必测清单与「发现 1 处
    系统性缺陷即全仓横扫同类 + F0 契约沉淀」纪律。
- 同步 `ms-ui` 版本基线至 `v1.1.3`，并在 `mugsun-ui` 补充 `revokeMsConsent()`
  与 Android 16 真机安全区/手势避让说明。
- 修复 `mugsun-db` 迁移转换与守卫说明：新增 `scripts/convert-new.py` 隔离转换
  单份未发布 PG 迁移（防覆写已发布 SQL，支持合理大小写与次版本），同步主库六
  目录与埋点库双目录、`ColumnCapacityGuardTest` 及 `--dry-run` 用法。
- 加固 `mugsun-doc` 上游同步核验步骤：要求 `--json --require-all` 核对无漂移
  与零 `git.errors`，并同步第 9 步为检查 `Docs CI` 内置 `deploy` 作业。
- 升级 `mugsun-patrol` 巡检脚本与范围：探针 3 严守 `FAIL > SKIPPED > PASS`
  fail-closed 纪律，修复 Bash 3.2 `set -u` 空参数兼容，取消 `mugsun-cloud`
  排除并新增 `--all-repos` 全生态 10 仓门禁支持。
- 在 `mugsun-audit` 下沉四道永久阻塞门禁：事务内禁存储/远程 I/O 与全库
  Redis `SCAN`、六方言禁裸 `.forUpdate()`、反向中文异常 i18n、SDK 禁假桩放水。

- 同步 `ms-ui` 版本基线至 `v1.1.2` 并保持 0 drift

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
