# 包、主题与数据契约

适用于下游 uni-app x Vapor。先在项目根目录运行 doctor，配置片段与已有键合并。文中的路径均相对宿主工程。

## 包清单

核心 ms-ui 1.1.6 提供 137 个组件。九个 1.1.6 扩展提供 14 个组件，合计 151 个。以 registry.json 的 module 和已安装 package.json 为准。

| 包 | 数量 | 标签或范围 |
|---|---:|---|
| ms-ui | 137 | 页面、输入、导航、反馈、AI、媒体等核心组件 |
| ms-kits | 6 | ms-auth-bar、ms-china-input、ms-pay-sheet、ms-permission-banner、ms-privacy-modal、ms-share-sheet |
| ms-blur | 1 | ms-blur |
| ms-camera | 1 | ms-camera |
| ms-chart | 1 | ms-chart |
| ms-editor | 1 | ms-editor |
| ms-graph | 1 | ms-graph |
| ms-markdown | 1 | ms-markdown |
| ms-svg | 1 | ms-svg |
| ms-webview | 1 | ms-webview |

隐私弹窗是 `ms-privacy-modal`，不存在 `ms-privacy-popup`。敏感能力留在扩展。编辑器依赖 Markdown，聊天渲染 Markdown 时也要安装对应包。不要把特定 App 的预装清单推广给所有宿主。

## 配置

### manifest.json

```json
{
  "uni-app-x": {
    "vapor": true,
    "vapor-render-target": "bytecode",
    "vapor-default-script-lang": "ts",
    "styleIsolationVersion": "2"
  },
  "web": { "darkmode": true },
  "mp-weixin": {
    "optimization": { "subPackages": false },
    "usingComponents": true,
    "lazyCodeLoading": "requiredComponents",
    "darkmode": true,
    "themeLocation": "theme.json"
  }
}
```

### theme.json

放在工程根或 CLI 工程的 src。下面的主题键和 pages.json 配套。

```json
{
  "light": {
    "navBgColor": "#f5f5f7", "navTxtStyle": "black",
    "bgColor": "#f5f5f7", "bgTxtStyle": "dark",
    "backgroundColor": "#f5f5f7", "backgroundTextStyle": "dark"
  },
  "dark": {
    "navBgColor": "#000000", "navTxtStyle": "white",
    "bgColor": "#000000", "bgTxtStyle": "light",
    "backgroundColor": "#000000", "backgroundTextStyle": "light"
  }
}
```

### pages.json

以下给出六项完整映射。以本地 `node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --print-snippets` 为准。只保留 doctor 命中的项，含间接渲染的子项，也可移至各页 style。ms-page 间接引用空态时也可能需要 illustration-art。弹窗宿主页注册在普通页面后。

```json
{
  "pages": [
    { "path": "pages/index/index", "style": { "navigationStyle": "custom", "disableScroll": true } },
    {
      "path": "uni_modules/ms-ui/pages/ms-feedback-dialog/ms-feedback-dialog",
      "style": { "navigationStyle": "custom", "disableScroll": true }
    }
  ],
  "globalStyle": {
    "navigationBarTextStyle": "@navTxtStyle",
    "navigationBarBackgroundColor": "@navBgColor",
    "backgroundColor": "@bgColor",
    "backgroundTextStyle": "@bgTxtStyle",
    "mp-weixin": {
      "usingComponents": {
        "calendar-panel": "/uni_modules/ms-ui/components/ms-calendar/calendar-panel",
        "cascader-panel": "/uni_modules/ms-ui/components/ms-cascader/cascader-panel",
        "picker-city-panel": "/uni_modules/ms-ui/components/ms-picker-city/picker-city-panel",
        "ms-picker-date-panel": "/uni_modules/ms-ui/components/ms-picker-date/date-picker-panel",
        "ms-tabs-nav": "/uni_modules/ms-ui/components/ms-tabs/tabs-nav",
        "illustration-art": "/uni_modules/ms-ui/components/ms-empty/illustration-art"
      }
    }
  }
}
```

### tsconfig.json

按现有工程二选一，追加到原数组，保留已有入口。doctor 支持 include 或显式 files，也可识别统一入口导入。检查 exclude 是否排除了 include 命中的声明。

```json
{ "include": ["App.uvue", "main.ts", "pages/**/*.uvue", "uni_modules/ms-ui/types/components.d.ts"] }
```

```json
{ "files": ["main.ts", "uni_modules/ms-ui/types/components.d.ts"] }
```

### App.uvue 与主题

在全局 `<style lang="scss">` 顶部加入 `@import './uni_modules/ms-ui/styles/index.scss';`。在启动回调合并一次 `setupMsUI({ themeMode: 'auto', preset: 'default', consentGranted: false })`。从 `@/uni_modules/ms-ui` 导入，避免重复初始化。品牌可选 default、obsidian、wechat、indigo。局部主题用 ms-config-provider；大字用 scale lg，减动效用 reducedMotion。

读取共享 ref `msConsentGranted`，在脚本中取 .value。用户同意后调用 grantMsConsent()，撤回时调用 revokeMsConsent()。UI 库只复位内存授权。宿主负责清除持久记录、停止监听与待处理任务，关闭预览并清掉敏感草稿。不要把重新进入页面当作重新授权。

## 版本与默认值

- **v1.1.0** 新增 --ms-color-control-border、--ms-color-placeholder 与语义前景 --ms-color-danger-text、--ms-color-success-text、--ms-color-warning-text。ms-divider 默认 hairline=true（0.5px 光学线），ms-overlay 默认 fullScreen=true。ms-button 默认 shape="rectangle"（8px），胶囊用 round。ms-modal 默认 buttonLayout="flush"，也支持 inset、vertical。ms-form 与 ms-form-item 继承 errorIcon（默认 false）、errorAlign（auto、left、right）。ms-card 的 headerBorder 默认 false，ms-title 支持 tone="tertiary"。
- **v1.1.1** 增加 --ms-color-primary-text，改进暗色危险文本、键盘与返回管理。遮罩文字用 --ms-color-on-overlay，浮层表面用 --ms-color-bg-elevated。
- **v1.1.2** 刷新 151 组件索引和示例。ms-page 默认 autoTheme=true，显式 auto-theme 便于审查。ms-button 的 md 档为 40px / 14px / 500。不要从索引推断版本新增项。
- **v1.1.3** 增加撤回、聊天输入与表单规则类型，改进 Android 16 底部避让、窄屏及异步校验。ms-permission-banner 的 tone 支持 default、primary、warning、danger。
- **v1.1.4** 修复 ms-footer 在 Android 的空值与渲染问题，改进 ms-overlay 滚动锁、窗口同步、失焦校验与方法契约。ms-footer-bar 是单独的操作栏。
- **v1.1.5** 用 runtime-safe 处理空值。诊断 API 默认关闭、零 PII、不自动发网，ms-devtool 新增诊断页签。修复 Android 16 嵌套文本样式告警、iOS 图表编译错误与 Web 观察器警告。
- **v1.1.6** 10 个 ms-* 包版本统一对齐 1.1.6，完成四端像素级真机修复（iOS ms-webview 离页卸载闪退、Android 16 滚动后 Toast 覆盖顶栏、鸿蒙 ms-modal-page 首帧隐身与 ms-tabbar 磨砂）。ms-webview 新增 allowLocalStatic、ms-chart 新增 bordered、ms-countdown 新增 separatorTone、ms-between-time 新增 showTrigger，index.ts 补齐 onMsDiagnosticsChanged 导出。

## 关键数据形状

在 llms-index.json 发现组件后按名称查 web-types.json 的 attributes、js.events 和 slots。registry.json 提供 module、files、registryDependencies、optionalDependencies、expose。方法参数查组件文档，公共类型查 uni_modules/ms-ui/types/index.ts。

- **ms-tabs** 的 items 可用字符串或 `{ label: '周末', name: 'weekend' }`。用 name 匹配 v-model，缺少 name 回退到下标。不要用 value 作为项标识。模型类型与 name 保持一致，用 Object.is 区分数字与字符串。
- **ms-chart** 的 list 可用 `[{ name: '周一', value: 18 }]`。此处 value 表示数值。不要把图表数据当作选项卡数据。
- **ms-chat** 的 messages 使用 `MsChatMessageInput[]`。role 为 user、assistant、system 或 tool。可传字符串或数字 id，正文用 content 或 text，format 可用 text 或 markdown。状态可用 pending、streaming、done 或 error。优先提供稳定 id。
- **ms-form** 的 `MsFormRule<T>` 支持 required、message、min、max、pattern、trigger 与 validator(value: T)。例如 `const topicRule: MsFormRule<string> = { required: true, message: '请填写主题' }`。校验器返回 boolean、string 或对应 Promise。异步规则需等待 validateAsync()。
- **ms-page / ms-footer-bar / ms-chat-composer** 在 #footer 让页面负责安全区和键盘，页面设置 `:safe-area-inset-bottom="true" :keyboard-avoid="true"`。操作栏设置 `:fixed="false" :safe-area-inset-bottom="false" :keyboard-avoid="false"`，输入栏也关闭这两个避让开关。两个子组件的底部避让默认均开启，避免重复留白。独立使用时只指定一个负责方。

## ms-page 页面骨架

```vue
<template>
  <ms-page auto-theme>
    <text>内容</text>
    <template #footer><text>底栏</text></template>
    <template #overlay><view /></template>
  </ms-page>
</template>
<script setup lang="ts">
</script>
```
