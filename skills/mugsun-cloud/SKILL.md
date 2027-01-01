---
name: mugsun-cloud
description: Implements Mugsun Cell microservices when adding a JDK 25 API, gateway route or Spring 7 @HttpExchange client. 微服务接口、网关路由与跨服务调用。不适用于单体项目。
license: MIT
compatibility: JDK 25, Maven and Python 3 in a Mugsun Cloud checkout.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# mugsun-cloud 开发

## 先确认仓库和改动边界

- 从仓库根读取 AGENTS.md、docs/architecture.md 和相关 POM。核对根 POM 的 modules，别按同名前缀猜模块。
- 找到 mugsun-cloud-rpc、mugsun-cloud-api、mugsun-cloud-services 和 mugsun-cloud-cell 后按下表选读。
- 同时涉及 boot 和 cloud 时，先拆成两份改动清单。单体模块设计交给 `mugsun-boot`。
- SQL 可复用 `mugsun-db` 的方言与保留字规则。Cloud 表归属、版本、路径和验证遵循本仓。
- 本仓只改 starter 接入和域级适配。上游自动配置、框架 SPI 定义或发布请求交给 `mugsun-core`。
- 遇到风险编号，先查根 CHANGELOG.md、相关实现和行为测试。只搜测试名可能漏掉编号。
- 只做前端交互时回到对应客户端仓库。涉及既有外部 HTTP 或 WebSocket 时先锁定兼容性。

| 当前任务 | 首先打开 |
| --- | --- |
| 内部读接口、RPC 失败、远程适配器 | [契约、调用与提供端](references/rpc-http-exchange.md) |
| 新表、领域事件、拆分部署与合并部署 | [Cell、迁移和事件](references/cell-and-domain-db.md) |
| 构建、架构审查、权限、回归选择 | [守卫与适用范围](references/guards-and-boundaries.md) |

## 画出最短调用链

先写清发起域、数据所有域、允许的服务名、租户来源、读写一致性和失败语义。
找到同一业务的现有端口、实现、测试，再确定要改哪些文件。

- 同域读写留在本域。跨域查询走契约和 SPI。跨域状态联动先设计本地事务和事件消费。
- 核心域 system、auth、log、resource、flow 要同时考虑 split 和 Cell。
- ai、gis、track 保持独立。admin 是可选监控应用。auth 模块直接位于仓库根。
- 使用 JDK 25、`com.mugsun.cloud.*`、Jackson 3。生产源码放在各模块 `src/main/`。
- contracts 只放纯 JDK 端口、DTO、事件与常量。API 禁止依赖 common。RPC 禁止依赖数据库。
- common 禁止 Mapper、`@Table` 和业务实现，主源码上限 84 个 Java 文件。config 不引入 Web 栈。
- 禁用 OpenFeign 和旧 InnerClient 系列。禁止跨域查表、复制单体源码或新增 `src/boot/`。
- 变更鉴权、租户、签名、调用方权限、公共接口、依赖或部署时，列出安全审查点。

## 依改动执行

- 内部读接口同步路径常量、调用策略、Spring 7 `@HttpExchange` 与提供端。只接受 POST JSON，租户来自已验证上下文。区分业务异常、真实零值和依赖不可用。
- 新表按域核对归属清单、版本和守卫。主域六方言 V 系列，独立 track 库两方言 T 系列。分别验证空库和升级。
- 跨域事件与本域写入共用事务。Relay 投递，消费者在本地事务内幂等处理。覆盖回滚、重试和租户隔离。

## 交付证据

按守卫清单选择 Maven 模块和测试，核对执行计数。split 验证远程 Bean 和降级，Cell 验证本地 SPI 优先且无自调用。
列明变更路径、两种部署的真实结果、首个失败模块与未覆盖项。
