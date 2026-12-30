---
name: mugsun-ui
description: 在 uni-app x 蒸汽模式工程中使用 Mugsun UI（ms-ui 与 9 个 ms-* 扩展包）构建五端页面、接入主题暗黑、隐私合规、AI 对话与图表，或排查跨端渲染与配置问题。当用户说「用 ms-ui 写页面」「接入 Mugsun UI」「uni-app x 组件」「小程序图标不显示」「蒸汽模式暗黑」时使用。
---

# mugsun-ui：uni-app x 蒸汽模式 UI 开发

## 触发词

ms-ui、Mugsun UI、mugsun-uniappx-ui、uni-app x 页面、蒸汽模式组件、ms-kits、ms-chart、ms-markdown、ms-blur、ms-ui-doctor、暗黑主题、品牌预设、小程序主包瘦身。

## 必问参数

1. **目标平台**：Web / 微信小程序 / Android / iOS / HarmonyOS 中实际要发布的端（决定是否涉及小程序字体与分包、iOS 26 液态玻璃、Android 权限浮层或鸿蒙返回栈）。
2. **页面形态**：普通业务页、表单录入页、分页信息流、AI 对话页，还是含相机/支付/隐私弹窗的上架合规页（决定是否按需引入 `ms-kits` 等扩展包）。
3. **主题与合规要求**：是否需要暗色模式、4 套品牌预设（`default`/`obsidian`/`wechat`/`indigo`）、适老化大字（`.ms-scale-lg`）、中英双语（`en-US`）或隐私同意前零设备信息采集。

需求与上下文已经明确的参数不要重复追问，按默认值直接落地。

## 默认值

### 环境与工程配置基线

- **HBuilderX 版本**：最低 `5.38`（推荐 `5.39+`，支持 iOS 26 原生 `<glass-effect-view>`、`caret-color` 与 Android 权限自动监听）。
- **脚本与样式模式**：`manifest.json` 必须开启蒸汽模式、样式隔离 2.0 与标准 TS：

```json
{
  "uni-app-x": {
    "vapor": true,
    "styleIsolationVersion": "2",
    "vapor-default-script-lang": "ts"
  },
  "mp-weixin": {
    "darkmode": true,
    "themeLocation": "theme.json",
    "lazyCodeLoading": "requiredComponents"
  }
}
```

- **全局样式与运行时入口**：
  - `App.uvue` 的 `<style lang="scss">` 顶部引入 `@import './uni_modules/ms-ui/styles/index.scss';`（同时载入亮暗变量、4 套预设、大字缩放与微信小程序图标字体）。
  - `App.uvue` 的 `onLaunch` 可选调用 `setupMsUI({ themeMode: 'auto', preset: 'default', locale: 'zh-CN', consentGranted: false })`；未配置时组件也可凭默认值运行。
  - 若需 App / Web 命令式轻提示与弹窗覆盖原生导航栏与 `tabBar`，在 `pages.json` 注册 `uni_modules/ms-ui/pages/ms-feedback-dialog/ms-feedback-dialog` 并设 `"navigationStyle": "custom"` 与 `"disableScroll": true`。
  - 在 `tsconfig.json` 的 `include` 加入 `"uni_modules/ms-ui/types/components.d.ts"`（或在 `App.uvue` 引入 `@/uni_modules/ms-ui`），自动获得全部 151 个组件的属性、事件、插槽与实例方法补全。

### 10 个组件包按需选型（核心包零敏感权限）

| 包名 | 组件数 | 何时引入 |
| --- | ---: | --- |
| `ms-ui` | 137 | 必装核心包：基础、表单、导航、展示、反馈、AI 对话与媒体组件，内置 388 个离线图标 |
| `ms-kits` | 6 | 需要隐私弹窗、Android 权限浮层、大陆证件/车牌输入、收银台、登录协议栏或分享海报 |
| `ms-chart` | 1 | 需要 8 种常用图表；五端默认零依赖 2D Canvas 直出，Web 端按需调用 `enableMsChartECharts()` 接入 ECharts 6 |
| `ms-markdown` | 1 | 免 `<web-view>` 原生渲染 Markdown，支持 AI 流式光标与长文档 `fastMode` |
| `ms-editor` | 1 | Markdown 源码编辑与实时预览（依赖 `ms-ui`、`ms-markdown`） |
| `ms-graph` | 1 | 原生 2D Canvas 树状、力导向与分层 DAG 关系图 |
| `ms-blur` | 1 | iOS 26+ 原生液态玻璃与跨端自适应毛玻璃 |
| `ms-camera` | 1 | 原生相机拍照、录像与实时扫码 |
| `ms-svg` | 1 | 本地与内联 SVG 动态着色（内置鸿蒙缓存解码） |
| `ms-webview` | 1 | 带默认拒绝主机白名单的安全网页容器 |

### 蒸汽模式与视觉硬红线

- **标准 TypeScript**：统一 `<script setup lang="ts">`，禁止 Options API 与 `UTSJSONObject` 专用方法；判空用 `== null` / `!= null`，跨类型键名、Tab `name` 或异步序号严禁裸 `==`（防 `0 == ''` 误判），须显式类型收窄或 `Object.is()`。
- **CSS 与主题令牌**：
  - 统一消费 `var(--ms-*, #{$ms-*})`（禁止不带回退值的 CSS 变量，禁止变量嵌套引用变量）。
  - 禁止后代/兄弟/子代关系选择器与 `:nth-child`；`@media` 仅允许 `prefers-color-scheme`。
  - 遮罩与深色浮层上的前景文字统一用 `var(--ms-color-on-overlay, #{$ms-color-on-overlay})`（`#ffffff`），严禁误用会随黑曜石暗黑翻转的 `--ms-color-on-primary`。
  - `v1.1.2` 令牌与发丝线：未选中控件边框使用 `--ms-color-control-border`，占位文案使用 `--ms-color-placeholder`，品牌与语义文本/图标前景色使用 `--ms-color-primary-text` / `--ms-color-danger-text` / `--ms-color-success-text` / `--ms-color-warning-text`；分割线统一采用 `0.5px` 光学发丝线（`scaleY(0.5)` / `scaleX(0.5)`）。
- **`v1.1.2` 默认外观与新增属性**：
  - `ms-page` 默认开启 `autoTheme=true`，自动托管暗黑根类与系统栏同步。
  - `ms-button` 默认 `shape="rectangle"`（`8px` 圆角，胶囊形态显式传 `shape="round"`），`md` 档位为 `40px / 14px / 500`。
  - `ms-modal` 默认 `buttonLayout="flush"`（通栏 `0.5px` 发丝线操作栏，保留 `inset` 与 `vertical` 布局）。
  - `ms-divider` 默认 `hairline=true`；`ms-overlay` 默认 `fullScreen=true`（Web 端覆盖 `44px` 顶栏，需保留顶栏时传 `:full-screen="false"`）。
  - `ms-form` / `ms-form-item` 新增 `errorIcon`（默认 `false`）与 `errorAlign`（`'auto' | 'left' | 'right'`）及上下文继承；`ms-card` 新增 `headerBorder`（默认 `false`）；`ms-title` 新增 `tone="tertiary"`；`ms-permission-banner`（`ms-kits`）新增 `tone`（`'default' | 'primary' | 'warning' | 'danger'`）。
- **模板与节点约束**：
  - 所有可见文字放在 `<text>` 内；`flatten` 仅可用于纯静态展示节点，严禁与 `v-if` / `v-show` / `@click` / 动画或动态 `:class` 共用。
  - 页面骨架优先使用 `<ms-page auto-theme>`；页级 `<ms-popup>` / `<ms-modal>` / `<ms-drawer>` / `<ms-feedback-host>` 放在 `#overlay` 插槽内，避免被 `<scroll-view>` 裁切或随多态切换销毁。
  - 嵌套 `<ms-popup>` 的全宽面板（如底部选择、操作表）传 `:body-padding="false"` 消除双层留白，严禁用负 margin 抵消父容器 padding。
- **隐私、手势与 Android 16 蒸汽运行期红线**：
  - 隐私合规：启动先传 `setupMsUI({ consentGranted: false })`，同意后调 `grantMsConsent()`，撤回时调 `revokeMsConsent()`（`v1.1.3`）停用主题监听；调试存储预览必脱敏 token/密钥/手机号。
  - **防原生闪退**：动态 `:style` 恒返可枚举对象 `{}`（严禁返回 `undefined`/`null`，防 Android 5.39 蒸汽引擎 `TypeError`）；Android 端脚本直写 `transform` 的节点严禁同挂 CSS `transition-property: transform`（防进/离页 `CancelAllAnimations` / `AnimationPropertyOwnership::Release` SIGSEGV）。
  - **手势、异步与边界**：凡绑 `@touchstart`/`@touchmove`/`@touchend` 的交互组件必成对补 `@touchcancel` 复位（禁误提交）；异步钩子（`beforeChange`/校验/上传/录像/WebView）必用单调序号 + `isDestroyed` 防过期回包；复用正则须重置 `lastIndex = 0`。
  - **Android 16 适配与窄屏**：底部弹层/选择器/键盘/对话栏须预留底部手势避让，`ms-page` 与 `ms-footer-bar` 协同去重安全区；暗黑浮层危险色过 WCAG AA `>= 4.5:1`；窄屏核验下探至 `354px`（Android DPI 实宽）。
  - 查组件 API 先读本地 `uni_modules/ms-ui/llms-index.json`（或在线 [uniappx/llms.txt](https://mugsun.com/uniappx/llms.txt)），严禁凭记忆猜属性名与事件名。

## 不适用于

- PC 管理后台页面（Vue 3 + Element Plus，请改用 `mugsun-pc` 与 `mugsun-design`）。
- Spring Boot 4 后端接口与多库迁移（请改用 `mugsun-design` 与 `mugsun-db`）。
- 修改 `mugsun-uniappx-ui` 组件库自身源码的内部门禁开发（以组件库仓库根目录 `AGENTS.md` 为准）。

## 步骤

1. **核对工程底座**：运行 `node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs .`，确认蒸汽模式、样式隔离 2.0、全局样式、`theme.json` 与 `ms-feedback-dialog` 配置无误。
2. **先查再写（零幻觉 API）**：打开 `uni_modules/ms-ui/llms-index.json`、`uni_modules/ms-ui/web-types.json` 或 [在线组件文档](https://mugsun.com/uniappx/) 确认要用的组件标签、属性、`v-model`、事件与插槽；优先复用 9 套现成场景骨架（工作台、登录、表单、信息流、瀑布流、搜索、筛选、设置、性能实验室）。
3. **编写页面代码**：
   - 优先使用 `<ms-page auto-theme>` 托管导航栏、暗黑根类、安全区与返回栈；自定义页面则绑定 `msThemeClass()` 并在 `onPageShow` 调用 `syncMsNavBar()`。
   - 多 TabBar 页在 `onPageShow` 调用 `activateFeedbackHost()` 确保命令式提示命中当前页。
   - 如需局部换肤（例如浅色页内嵌暗黑卡片），使用 `<ms-config-provider theme="dark">` 包裹，不手写硬编码色值。
4. **自检红线与体检**：再次运行 `node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict`，确保 0 `ERROR`、0 `WARN`（零非授权 `@media`、零 `flatten` 误用、零无回退 `--ms-*` 变量）。
5. **多端核验**：
   - 在目标端（Web / 微信小程序 / App）实跑「进页 → 交互 → 离页卸载」全生命周期并拉崩溃日志，核对亮/暗对比度（含浮层危险色 `>= 4.5:1`）、窄屏（`354px`/`320px`）、Android 16 底部手势避让、大字号（`.ms-scale-lg`）与返回键逐层关弹层。
   - 微信小程序发布构建确认主包不超限（开启 `lazyCodeLoading: "requiredComponents"` 并按需分包）。

## 产出

- 符合 uni-app x 蒸汽模式与标准 TS 规范的 `.uvue` 页面代码（零样式补丁、零硬编码主题色）。
- `node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict` 的真实通过输出。
- 涉及扩展包或权限变动时，附上新增 `uni_modules/ms-*` 包清单与 `pages.json` / `manifest.json` 变更点。
