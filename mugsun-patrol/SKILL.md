---
name: mugsun-patrol
description: 在 mugsun 全系列仓库（默认快检 mugsun-boot 与 mugsun-pc，加 --all-repos 覆盖 mugsun-cloud/core/track/app/ui/sdk/start/docs）执行确定性健康巡检并按 P0/P1/P2 优先级修复问题（确定性探针记分卡 + 独立双审验收 + 单调指标留优回退 + mugsun-debug/mugsun-tdd/mugsun-audit 闭环）。当用户说「巡检」「体检」「自己找问题」「自动清 P0」「看看项目还有什么问题」「更新巡检报告」「patrol」时使用。
---

# mugsun-patrol：主动体检雷达与自治修复闭环

## 触发词

巡检、体检、自己找问题、自动找 bug、自动修问题、自动清 P0、巡检报告、质量记分卡、跑一轮巡检、patrol、mugsun-patrol。

## 必问参数

按用户意图判定模式，已有明确指向则直接开跑，不多问：

1. **运行模式**：
   - **仅巡检出报告**（默认）：跑确定性探针，更新工作区根目录的 `PATROL_REPORT.md`，输出按 P0/P1/P2 排好的真实问题清单与日志路径，**不改业务代码**。
   - **巡检 + 自动清队列**：按用户指定范围（如「清 P0」「自动修前 3 个 P1」）逐项走自治修复闭环。
2. **可选重型探针**：默认跑全模块守卫 + 契约 + 前端静态/单测 + AST 野生按钮/跨端 CDC/SAST + 在线冒烟/交互/大厂特性/全菜单巡检；按需追加 `--with-ui-check`（4 组合真实 Playwright UI 自检，对应 PR `UI self-check`）、`--with-pruning`（4 组合按需裁剪构建）、`--with-audit`（全栈 88 路由交互审计）、`--require-live`（在线服务未起即标 P0 阻断）、`--with-fast`（后端 `-Pfast` 全量单测）或 `--with-mutation`（PITest + StrykerJS 默认变异套件）。

## 默认值

- **范围**：默认快检 `mugsun-boot` 与 `mugsun-pc`；加 `--all-repos` 覆盖全系列生态仓（含 `mugsun-cloud`、`mugsun-core`、`mugsun-track`、`mugsun-app`、`mugsun-uniappx-ui`、`mugsun-uniappx-sdk`、`mugsun-start`、`mugsun-docs`），不再排除 `mugsun-cloud`。
- **报告位置**：工作区根目录 `PATROL_REPORT.md`（由脚本按自身位置自动推导父目录，或由环境变量 `MUGSUN_ROOT` / `REPORT_FILE` 指定；与 `mugsun-roadmap` 共用同一张 5 列表格与状态词：`待处理` / `进行中` / `已完成` / `已阻塞`）。
- **状态保护**：重跑巡检脚本会**保留已记录的 `已完成`（含提交 SHA）与 `已阻塞`（含阻塞原因）行**，只刷新活跃探针结果，绝不覆盖擦除历史进度；每次运行的完整失败日志保存在 `$MUGSUN_ROOT/.patrol-logs/<时间戳>/` 供直接查阅。
- **优先级分级**：
  - **P0（阻断/安全/5xx/崩溃/冒烟失败）**：全 5 模块架构/i18n 守卫失败、仓内 CI 门禁（已发布迁移、离线图标、`check-dist-no-eval`、产物预算与 `:deep(` 泄露）失败、黄金冒烟/交互冒烟失败、巡检脚本登录/菜单加载失败、接口 HTTP 5xx 或 HTTP 200 业务 `code=5xx`、未捕获 JS 异常、主内容区白屏、`<ArtException>` 异常页。
  - **P1（红灯单测/接口 4xx/业务 4xx/控制台报错/隐性跳转/lint 或 TS 错误/变异硬门禁未过）**：后端契约红灯（如 `DemoReadOnlyEndpointsTest`）、前端 `typecheck` / `lint` / `vitest` 失败、核心类变异测试低于硬门禁（后端 PITest 100%、前端 StrykerJS 90%）、菜单页 4xx 或业务 4xx、错误 toast、异常重定向。
  - **P2（可观测告警与代码异味）**：变异报告格式解析异常、非阻断性告警。
- **单调留优与工作区安全铁律**：
  - 每次只认领 **1 个问题**，在干净上下文中按 `mugsun-debug` → `mugsun-tdd` 修复；
  - 提交策略严格遵循目标仓 `AGENTS.md` 与 `mugsun-commit`；
  - **回滚安全前提**：动手前先核查 `git status`，若存在无关未提交改动，改用独立 `git worktree` 或先与用户确认；最多自修 2 轮，失败仅回退本轮改动并在 `PATROL_REPORT.md` 标为 `已阻塞` + 原因。
  - 交付前必须通过**独立只读审查视角**（遵守 `mugsun-audit` 门禁：含 UI 四状态截图与安全敏感改动双审），且**最后一次编辑后新鲜实跑全绿 + 指标不退步**才允许提交。
- **Generator / Evaluator 独立评估原则**：写代码（Generator）与最终验收（Evaluator）分离——单测与 mock 只能做开发期快速反馈，严禁用来替真后端/真浏览器签字；凡 UI 或全栈链路改动，最终签收必须通过真实 Playwright 浏览器断言（`test:ui-check` + `test:smoke` + `test:smoke:interactive` + `bigtech-features-smoke` + `test:patrol` + 实时 OpenAPI `check-cross-stack-cdc.mjs`），且所有真实环境抓出的缺陷必须同步焊入永久静态/AST/Playwright 护栏（Harness Engineering）。
- **大规模视觉与 E2E 分层采证纪律（Playwright 驱动、DevTools 排错、审片隔离）**：
  - **常规批量页走真交互脚本，拒绝空转也拒绝逐页手点**：大批量全路由巡检由 AI 编写并运行真实交互 E2E 脚本（真实点击、填表校验、弹窗/CRUD、亮暗与窄屏切换 + 录屏/关键态截屏 + 0 console/pageerror/HTTP4xx5xx/水平溢出硬断言）并发采证并保留为长期回归用例；Chrome DevTools MCP 聚焦 ~20% 高风险核心交互页（登录/工作台/AI/复杂设计器）探索与失败根因排错。
  - **审片上下文绝对隔离与关键帧 PNG 优先（防多模态延迟退化）**：单页 1–2 张截图可直看；凡录屏逐帧审片或批量（> 3 张/多页）视觉验收，主会话与长驻 Worker 严禁直接 `read_file` 加载视频或大批量截图，须先跑零 token 自动化预检（黑帧/白屏/报错/溢出），再委派**一次性只读子 Agent**审片：**优先用 `ffmpeg` 在关键操作与疑似闪屏时刻抽 3–6 张关键帧 PNG 精查**（若需看视频仅限单段 `low` 分辨率 1 FPS 扫查，严禁循环叠加多段 `high`/高 FPS MP4），只回传纯文本缺陷单（时间戳 + 表现 + 优先级）。

## 不适用于

- 从零设计全新业务模块或新表（走 `mugsun-spec` / `mugsun-design` / `mugsun-db`）。
- 涉及已发布迁移改写、破坏性 API 变更或公开发布（必须人工拍板）。

## 步骤

### 阶段 A：运行确定性体检雷达（自己找问题）

1. 运行巡检脚本（位于本技能目录 `scripts/run-patrol.sh`，可设 `MUGSUN_ROOT` 覆盖工作区根目录）：
   ```bash
   ./mugsun-patrol/scripts/run-patrol.sh
   # 可选参数：
   #   --with-ui-check（4 组合真实浏览器 UI 自检，对应 PR 必过检查 UI self-check）
   #   --with-pruning（4 组合模块裁剪打包验证）
   #   --with-audit（全栈 88 路由真交互审计 e2e-audit）
   #   --require-live（前后端未在线时按 P0 阻断，不静默 SKIP）
   #   --all-repos（加跑全生态 8 仓门禁）、--with-fast（后端 -Pfast 单测）、--with-mutation（PITest+StrykerJS）
   #   --offline（Maven 离线）、--no-fail（仅出报告返回 0）
   ```
2. 脚本按顺序运行真实探针并保留日志：
   - **探针 1**：`mugsun-boot` 全 5 个模块（`core`/`ai`/`gis`/`track`/`server`）全部 `*GuardTest,*I18nBundleTest`（含 `PaginatePageSizeGuardTest`、`HighVolumeIndexGuardTest`、`ProdJacksonTestGuardTest`、`ProtectedTableGuardTest`、`TenantSurfaceGuardTest`）；
   - **探针 2**：`mugsun-boot-server` 契约清单测试 `DemoReadOnlyEndpointsTest`（带 `-am`，不吃旧 jar）；
   - **探针 3**：必查 `mugsun-boot/scripts/check-released-migrations.sh`、`mugsun-boot/scripts/ci/test_migration_guard.py`、`mugsun-pc/scripts/ci/check-offline-icons-vs-boot.sh`、`mugsun-pc/scripts/gate/check-wild-buttons-ast.mjs`、`mugsun-pc/scripts/gate/check-cross-stack-cdc.mjs`（后端在线时实时拉取 `/v3/api-docs` 校验真实 OpenAPI 契约，离线时降级 `--skip-openapi`）及 `mugsun-pc/scripts/gate/run-security-scans.mjs`（离线 SAST 含 `canary=true` 与 `sast_err=0`）。缺基线、脚本或 Python 3 时记录 `SKIPPED` 和原因，按 P0 未完成处理，汇总优先级为 `FAIL > SKIPPED > PASS`。仅有 `dist/assets` 时追加 `check-dist-no-eval.sh` 和仓内提供的 `check-dist-budget.sh`，不适用项记为 `N/A`；
   - **探针 4**：`mugsun-pc` 静态与单测三件套（`pnpm run typecheck`、`pnpm run lint`、`pnpm test` 含 `noUnscopedDeep.test.ts`、`btn-permission.test.ts` 与 `c4EngineeringMoatGuards.test.ts`）；
   - **探针 5**：若前后端服务在线（默认 `:3006` + `:8080`，可用 `SMOKE_BASE_URL` / `BOOT_HEALTH_URL` 覆盖；传 `--require-live` 时未在线直接记 P0 `FAIL`），执行 `pnpm test:smoke`（黄金冒烟）+ `e2e-smoke/interactive-smoke.spec.ts`（交互检索/表单校验/390px 窄屏与暗色零溢出）+ `e2e-smoke/bigtech-features-smoke.spec.ts`（脏表单守卫/命令面板/大厂交互）+ `PATROL_REPORT_ONLY=1 pnpm test:patrol`（全菜单无头爬虫）；
   - **可选探针 6–11**：`--with-ui-check`（4 组合 `pnpm test:ui-check`）、`--with-pruning`（`check-module-pruning.sh`）、`--with-audit`（`playwright.audit.config.ts` 全栈交互审计）、`--with-fast`、`--with-mutation`（后端 5 核心安全类 PITest 100% 硬门禁 + 前端 StrykerJS 90% 硬门禁）与 `--all-repos`（`mugsun-cloud` 域分库/dev 校验、`mugsun-core` 工作流、`mugsun-track` 类型与单测、`mugsun-app` `check:all`、`mugsun-uniappx-ui` `verify-all --ci`、`mugsun-uniappx-sdk` 校验套件、`mugsun-start` 打包校验、`mugsun-docs` 工作流与同步自测；严格 fail-closed，`FAIL > SKIPPED > PASS`）。
3. 脚本更新 `$MUGSUN_ROOT/PATROL_REPORT.md`（保留已有 `已完成` / `已阻塞` 记录）；发现 P0/探针异常返回退出码 `2`，存在 P1 返回 `1`，全绿返回 `0`。
4. 读出 `PATROL_REPORT.md` 与关键失败日志，向用户汇报真实结果。若用户仅要求巡检，到此结束。

### 阶段 B：有界自治修复循环（自己改、自己验、自己沉淀）

当用户授权清理指定批次（如「清 P0」「修前 N 项」）时，可串行或配合 `mugsun-roadmap` 派发独立子 Agent 逐项执行：

1. **认领 1 项**：将 `PATROL_REPORT.md` 中该行状态改为 `进行中`；核对目标仓 `git status` 干净。
2. **定位、同类横扫与修复**：
   - 先走 `mugsun-debug` 证实根因（`文件:行号` + 复现证据）；
   - 凡证实为系统性缺陷（如 `:style` `undefined`、漏 `@touchcancel`、缺异步 `seq` 锁、裸 `.forUpdate()`），**立刻全仓检索同类病灶（Sweep All Siblings）**建 F0 红灯契约一并清零，禁止只补单点；
   - 再走 `mugsun-tdd` 先写必红回归测试 → 最小干净修复 → 重构 → 新鲜实跑定向测试、守卫与适用冒烟（移动端须覆盖 `354px` 窄屏、底部手势避让及真机「进页→交互→离页卸载」`logcat`/`hilog` 零崩溃）。
3. **独立只读双审（禁止橡皮图章）**：
   - 由独立只读审查视角/子 Agent **亲自读取 `git diff`、涉及源码并复核真实命令退出码与日志**（不得仅凭修改者口头汇报签字），依次审：
     - **审 1（根因与契约契合）**：是否真修根因、有无打补丁敷衍、有无越界改动；
     - **审 2（质量与 `mugsun-audit` 门禁）**：租户/安全/生产 Jackson 语义、UI 改动是否补齐四状态证据、敏感改动是否标注需安全审查、能否焊成永久守卫。
4. **单调门禁与落盘**：
   - 双审通过 + 新鲜实证全绿 → 按 `mugsun-commit` 更新 `CHANGELOG.md`（每行 <= 80 字）并提交，将 `PATROL_REPORT.md` 该行标为 `已完成` + 提交 SHA；
   - 若连续 2 轮修复失败或引入新红灯 → 回退本轮未生效改动（`git diff` 确认干净），在 `PATROL_REPORT.md` 标为 `已阻塞` + 卡点原因，不破坏后续项。
5. **收尾复检**：本批结束后重跑一次 `run-patrol.sh`（自动保留 `已完成`/`已阻塞` 历史），用前后实测数字对比证明问题数真实下降。

## 产出

- 最新 `PATROL_REPORT.md`（探针总览、统一 5 列状态表、失败日志路径与保留的历史处理记录）。
- 若执行了自动清理：每项提交 SHA、新鲜实跑结果、双审结论、新增永久守卫清单、前后对比数字，以及任何 `已阻塞` 项的明确原因。
