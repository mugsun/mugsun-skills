---
name: mugsun-uniappx-sdk
description: Implements Mugsun uni-app x UTS plugins when extending platform bridges and SDK contracts. 开发五端原生插件，验证鸿蒙、Android、iOS 接口快照。不覆盖应用层调用与组件选型。
license: MIT
compatibility: Node.js >= 22.15, npm, Python 3 and the target platform toolchain for device builds.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---
# Mugsun uni-app x SDK
在含 `sdk.registry.json`、`uni_modules/` 和 `scripts/check-sdk.mjs` 的 SDK 根目录执行。

业务页面、会话与应用集成归 `mugsun-app`。页面选用 `ms-ui` 和主题交 `mugsun-ui`，组件库与演示归 `mugsun-uniappx-ui` 仓库。SDK 维护原生能力、`ms-*-view`、适配器和随附自测。官网交给 `mugsun-doc`。

## 修改顺序

1. 按 ID 查注册表、错误表、基座与宿主声明、Profile、页面和测试。改动前运行 `node scripts/api-snapshot.mjs --check`，记录已有漂移。
2. 读 [架构与契约](references/architecture-and-contracts.md)。新增插件先登记，再用脚手架预演。新增方法先写失败用例，逐个检查 Android、iOS、Harmony、Web 和小程序根入口的真实源码。
3. 同步接口、五端实现、错误语义和公开适配器。检验成功、拒绝与 complete 恰好一次。验证不支持路径的真实码与 rawCode，不能只测 VIRTUAL_UTS。
4. 共享桥只改 `shared/sdk-bridge/`，改后运行 `npm run sync:shared`。按需更新视图、自测、宿主配置、插件 README 和日志。
5. 按 [验证门禁](references/verification-gates.md) 先跑目标测试，再查快照。只在确认预期差异和兼容性后执行 `node scripts/api-snapshot.mjs --update`。复核锁与索引。

## 全量验收

```sh
npm run check:all
node scripts/api-snapshot.mjs --check
node scripts/doctor.mjs --self-check
node scripts/benchmark-sdk.mjs --check
```

全量单测含真实快照断言。更新前如该项失败，保留结果并单列其余测试。更新后必须无过滤重跑。实现体漂移可能完全不影响快照。

分别报告各端行为、生成物、退出码和通过、失败、跳过数。按影响追加装配、编译与设备验证。缺工具时列出未测项，无实测证据不改 QA 台账。
