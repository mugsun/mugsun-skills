---
name: mugsun-track
description: Instruments Mugsun browser analytics when extending @mugsun/track-web events and PII masking. 开发前端埋点 SDK、同意撤回、隐私脱敏和会话回放。不包括服务端接收或数据表迁移。
license: MIT
compatibility: Node.js and project dependencies for TypeScript, Vitest and bundle size checks.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# mugsun-track 浏览器 SDK

先看改动位置。浏览器采集与发送归这里。`/track/collect` 接收端与单体业务建模归 mugsun-boot，管理端页面归 mugsun-pc。Java 构件归 mugsun-core，云部署归 mugsun-cloud。

## 执行顺序

1. 读 AGENTS.md、package.json 和 [构建与保护范围](references/checks.md)。记录干净基线、版本和受保护文件。改包版本时手动同步 src/version.ts 的 SDK_VERSION。
2. 从 src/index.ts 跟踪浏览器装配、adapters 和插件。可选功能留在插件层，保持 src/core.ts 和 src/core/ 精简。选项同步 src/types.ts 与 src/core/config.ts。
3. 按 [隐私测试矩阵](references/privacy.md) 验证授权、撤回、屏蔽与插件重启。说明数据路径、默认值和未覆盖范围。
4. 分报 tsc、Vitest、tsup、导出检查与 report-size.mjs。给出双格式 gzip 改前值、改后值、增量与余量。
