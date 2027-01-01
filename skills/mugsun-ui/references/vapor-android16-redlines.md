# Vapor 与 Android 16 运行时红线

## 组件隔离和样式

- HBuilderX 最低 5.38，推荐 5.39+。使用 Vapor 字节码、标准 `<script setup lang="ts">` 和 Style Isolation 2.0（isolated）。用公开 props、插槽、custom-class 和主题变量。不要依赖跨组件选择器穿透。
- 可见文字放在 text。使用单类名，禁止后代、子代、兄弟、:nth-child 等关系选择器。@keyframes 用小写短横线，@media 只允许 prefers-color-scheme。减动效使用库配置。
- 每个 `var(--ms-*, fallback)` 都有有效回退。例如 `var(--ms-color-on-overlay, #{$ms-color-on-overlay})`。局部 SCSS 需要先导入 tokens-core.scss 或 tokens.scss 使回退值可用。不可在变量定义中再引用另一 CSS 变量。
- 遮罩和反色图标用 --ms-color-on-overlay，黑曜石暗色下 --ms-color-on-primary 可能翻转。浮层背景用 --ms-color-bg-elevated。危险文本用 --ms-color-danger-text 并实测暗色普通文字 WCAG AA 对比度 >= 4.5:1。
- flatten 仅用于静态展示节点。与 v-if、v-else-if、v-else、v-show、ref、事件、动态 :class 或 :style、:flatten、selectable、hover-class、动画同节点时移除。不得给交互链接强制拍平。
- 页面弹窗进 #overlay，底栏进 #footer。嵌套全宽 ms-popup 设置 `:body-padding="false"`，避免负 margin 补偿。返回键应逐层关闭浮层。

## Android 16 / HBuilderX 5.39+

1. 动态 :style 始终返回可枚举对象，无样式时返回 {}。严禁 null 或 undefined 触发原生枚举错误。
2. 同一节点不能同时由 JS 直接写 transform 和 CSS transition-property: transform 驱动。分层或只留一个控制方，避免离页取消动画时崩溃。
3. touchstart、touchmove、touchend 配套 @touchcancel。取消时复位坐标、定时器和按压状态，绝不提交。
4. 异步校验、切换、上传、录制和 WebView 使用单调序号与 isDestroyed。每次请求递增，回写前同时核对序号和存活状态，卸载时置位并使序号失效。清除定时器和监听。
5. 复用带状态正则前设置 lastIndex = 0。判空用 == null 或 != null。跨类型键先收窄或用 Object.is，避免数字 0 和空串误判。App 不用 word-break: break-word。
6. 在 354px 和 320px 窄屏验证亮暗、大字和横竖屏。实测手势底边、键盘进退、输入栏、弹层、返回再进入。页面与操作栏只保留一层安全区。检查滚动、取消和频繁进出时的日志。

## 责任边界

消费端只改宿主代码，复现库问题时提交最小示例、版本、平台、操作与日志。禁止手改已安装的 uni_modules/ms-*。mugsun-app 的 MCP、app-page 和装卸命令限该宿主。

维护库时切换到 mugsun-uniappx-ui/AGENTS.md 与 .agents/skills/ms-*。内部 MS-PRIORITY、ms-ledger-driven-qa、ms-systematic-debugging、ms-verification-before-completion 管理蓝图、令牌、根因修复、逐页录屏和发布门禁。它们不随下游消费技能分发。静态通过不能证明真机交互已验证。
