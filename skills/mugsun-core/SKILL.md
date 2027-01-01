---
name: mugsun-core
description: Maintains Mugsun libraries when updating the BOM, mugsun-core-tool, Spring Boot 4 starters and Maven -Prelease Javadoc. 维护零依赖工具与自动配置。不负责业务模块与服务编排。
license: MIT
compatibility: JDK 21 and Maven for tests and Javadoc.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# mugsun-core 基础库

先确定交付物。公共 Java 构件归这里，包括 mugsun-starter-cloud 本身。

- 单体业务、租户与接收端归 mugsun-boot，数据库迁移归 mugsun-db。
- 云服务编排归 mugsun-cloud，管理端页面归 mugsun-pc，浏览器采集归 mugsun-track。

## 执行顺序

1. 读仓内 AGENTS.md、父 POM 和邻近测试。核对版本、签名与缺省行为，标记破坏性变更。
2. 按 [模块实现与排错](references/modules.md) 的 2000★ 分界评估依赖。工具保持零 Spring、零运行时依赖。新 Starter 同步根模块、BOM 和 imports。
3. 按 [运行契约](references/contracts.md) 同步返回文案、序列化和执行顺序。先跑受影响模块及消费者，再单跑 JDK 21 下的 Maven -Prelease Javadoc。首轮结果、重试和未覆盖项分开记录。
4. 构件发布到 Maven Central 后，若要在脚手架开放选择，再查 [目录联动](references/catalog.md)。
