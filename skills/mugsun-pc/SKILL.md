---
name: mugsun-pc
description: Builds Mugsun admin pages when using Vue 3.5, Element Plus, Vite, useCrud, ArtTable or v-perm. 实现管理台表单、路由与按钮权限。不处理移动端或后端接口。
license: MIT
compatibility: Node.js >= 22.13 and the pnpm version pinned in package.json.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# mugsun-pc 管理台开发

在仓库根目录读本仓 `AGENTS.md` 和生产页面，按源码核对约定。
按 `package.json` 的 `packageManager` 用 pnpm，Node ≥ 22.13。
390px 管理台仍归这里。应用页交 `mugsun-app`，移动组件交 `mugsun-ui`，单体接口交 `mugsun-boot`，迁移交 `mugsun-db`。
跨端先对齐接口与菜单权限，只交付 PC 部分。
Harness v3.0 MCP Golden Path · `mugsun_inspect_workspace` → `mugsun_get_recipe` → 按需查 `mugsun_inspect_boot_contracts`、`mugsun_inspect_pc_catalog`、`mugsun_inspect_ui_component` → `mugsun_scaffold_feature` 预览 → `mugsun_check_file` 逐文件复核。

## 按任务选读

- 新增资源、改表格或处理权限时读 [CRUD 与架构](references/crud-and-architecture.md)。
- 定位失败、改基础组件或准备合并时查 [门禁与修复表](references/gates-and-guards.md) 对应章节。
- 涉及可见交互时按 [界面自查](references/ui-self-check.md) 补齐截图与人工验证。

## 提交前必须满足

1. 所有后端请求与 WS 使用 `/api/` 前缀，业务接口统一走 `@/utils/http`。
   会话、租户和真实授权由服务端决定。禁止伪造请求头、添加跳权逻辑或写入凭据。
   按白名单组装查询和写入数据。移除空筛选值，保留合法的 `0` 与 `false`。
   需要请求标识时使用 `newTraceId()`（`@/utils/http/traceId`），禁止直接调用 `crypto.randomUUID`。
2. 对齐后端权限码、菜单和接口。业务按钮用同节点的 `v-perm` 或 `hasPerm`。
   `v-auth` / `hasAuth` 有不同的权限来源，无法通过危险按钮检查。
   每个业务 `ElButton` 都要有真实 `data-gate-action`，包括弹窗、表格插槽及 `h()`。
   合法值是 `create edit delete query toggle export import submit special`。
   破坏性权限固定用 `delete`。仅无权限码的外壳动作如取消可用 `data-gate-ignore="shell"`。
   新增主按钮和表格操作列 link/text 按钮加前置语义图标，核实离线图标已收录。
3. 路由页只有一个可透传 class 的根元素，弹窗也放在根内。每个 SFC 少于 1000 行。
   TS 与 SFC 脚本不新增显式 `any`。核心层逐文件为零，全仓上限为 1。
   禁止动态执行字符串、写入未经净化的 HTML、硬编码密钥或给源码注释加个人署名。
4. `src/views` 和 `modules` 的页面、脚本、样式不用硬编码 HEX，包括 CSS 变量回退值。
   优先 `var(--el-color-primary)`、`var(--el-border-color)`、`var(--art-primary-text)`。
   `:deep()` 只放进无 `@reference` 的 scoped 块。全局样式及其引入文件避免深度选择器。
5. 中英文同步改 `src/locales/langs/{zh,en}.json`。节点形状、叶键、命名插值集合一致。
   英文禁中日韩统一表意文字、中文及全角标点。组件内 `useI18n().t`，普通脚本调用时再 `$t`。
   禁止模块加载或 `withDefaults` 阶段急切求值。可选模块保持懒加载。
6. `ElDialog` 显式写 `:close-on-click-modal="false"`。必填错误显示在字段下。
   异步确认要处理取消，阻止重复保存。密码框显式设置合适的 `autocomplete`。
   不降低门禁阈值、不靠改事件名、滥用豁免或绕过扫描来消除报错。

标准列表按 CRUD 清单核对接口、`useCrud`、`ArtTable` 的列持久化、查询重置和弹窗回归。

## 验证顺序

在仓库根目录按退出码和断言逐项验收。
把示例 `param` 换为实际改动范围，额外纳入变动的 API、单测和模块路径。先生成声明再调用 ESLint。

```sh
pnpm run typecheck
pnpm exec eslint src/api/system-manage.ts src/views/system/param
pnpm exec stylelint "src/views/system/param/**/*.vue"
pnpm run check:wild-buttons
pnpm exec vitest run tests/unit/style/ tests/unit/security/ tests/unit/locales/ tests/unit/system/btn-permission-scan.test.ts tests/unit/i18n/noEagerModuleI18n.test.ts tests/unit/offline-icons.test.ts
```

改界面另跑 `pnpm run test:ui-check` 并人工看空提交、英文、暗色、390px。
全量验证用 `pnpm run lint`、`pnpm run test`、`pnpm run build`，产物检查见门禁表。
跨仓检查见门禁表。核实后端权限集合、图标样本、在线文档与实际执行的扫描器。
只有权限码被提取不能证明后端已经授权，内置 SAST 零命中也不能代替 Trivy。
真实接口、认证或网关链路需要对应环境与 `pnpm run test:smoke`。
区分代码断言、工具启动失败、缺少扫描器和未执行的检查。按实际结果报告。
