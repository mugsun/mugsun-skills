---
name: mugsun-ui
description: Builds Mugsun Vapor screens when integrating ms-ui components in uni-app x. 为移动页面选包、接入表单、明暗主题和隐私授权。不处理桌面管理台或应用业务编排。
license: MIT
compatibility: uni-app x Vapor, HBuilderX >= 5.38 (5.39+ recommended), TypeScript, Node.js for doctor
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
  ms_ui_version: "1.1.6"
  addon_version: "1.1.6"
---

# Mugsun UI 消费端开发

先确认目标端、页面类型和隐私边界。已知信息直接复用。
只改宿主工程。组件库维护、发布和全库验收交给上游。
下面的命令都在包含 manifest.json 的工程根目录运行。
应用业务流程交 `mugsun-app`，PC 管理台交 `mugsun-pc`，单体接口交 `mugsun-boot`。
Harness v3.0 MCP · 可用 mugsun_inspect_ui_component、mugsun_get_recipe、mugsun_scaffold_feature 与 mugsun_check_file。

## 1. 记录基线

```sh
node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs .
node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --print-snippets
```

记录现有告警，核对已安装核心包与扩展包的 package.json。
配置、选包、主题或数据绑定前，读 [包、配置与契约](references/packages-and-tokens.md)。
保留入口页和已有工程参数，按需合并配置。
开启 Vapor、TS、样式隔离 2.0、web.darkmode 和微信按需注入。
确认 theme.json、全局样式和组件类型声明已接线。

## 2. 两层查证，缺一不可

在 uni_modules/ms-ui 下限定查询，避免输出整份大文件。
- 发现候选组件及所属包时只查 llms-index.json。
- p <= 6，e <= 5，索引含 0 slots。缺项不能证明 API 不存在。
- x 只有公开方法名。不可从名称推断签名或默认值。
- 确认契约时按标签查 web-types.json 的 attributes、js.events、slots。
- 查 registry.json 的 module、files、依赖和 expose，确认扩展已安装。
- 用 llms-full.txt 对应条目核实 props、事件、插槽和方法。
- 数组项、枚举、事件载荷和泛型再查 types/index.ts 或组件声明。
- v-model 同时核对 modelValue 和 update:modelValue，具名模型同理。
- 命名导入核对 index.ts。证据不足先定位定义，禁止猜测。
- ms-tabs 对象用 name 标识，AI 消息用 MsChatMessageInput。

## 3. 编写与接线

写模板、样式、手势或异步逻辑前读 [Vapor 与 Android 红线](references/vapor-android16-redlines.md)。
按包与契约中的 `ms-page` 示例接线。

- 弹窗放 #overlay，固定输入栏放 #footer，底部安全区只留一份。
- 局部暗色用 ms-config-provider，令牌带回退值。
- 微信根据 --print-snippets 登记内部静态子组件。
- 在 pages.json 的 globalStyle 或页面 style 合并 mp-weixin.usingComponents。
- 仅登记命中的子项。manifest 的开关不能代替具体映射。
- 按需注册 ms-feedback-dialog，禁止把它设为首页。

### 隐私生命周期

- App.uvue 启动时 setupMsUI({ consentGranted: false })。
- 页面读取共享 msConsentGranted，重进时保持一致。
- 用 ms-kits 的 ms-privacy-modal 展示说明，接受后 grantMsConsent()。
- 拒绝保持关闭。撤回调 revokeMsConsent()，同步清理宿主缓存和监听。
- 授权前不启动敏感采集，权限用途预览关闭自动监听。

## 4. 复核

```sh
node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict
```

要求退出码 0、0 ERROR、0 WARN。对改动页复核完整契约。
按实际目标端验证 Web、微信、Android、iOS、HarmonyOS。
测试进页、交互、返回、卸载、重进与授权撤回。
检查亮暗、354px 窄屏、大字、键盘、手势安全区及微信主包。
交付列明文件、版本、真实命令结果、已测平台和未验证项。
