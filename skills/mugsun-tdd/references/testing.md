# 测试与验收矩阵

先看目标仓的构建文件、脚本和 CI。以下是定位入口的例子，版本、模块名、工具和阈值以当前仓库为准。

| 变更范围 | 定向验证 | 扩大验证 |
| --- | --- | --- |
| Boot 模块 | `mvnd -B -pl <模块> -am test -Dtest=<类>` | 确认实际执行了目标测试。无 mvnd 时按项目选 Maven 或包装器。有 fast 配置才跑 `-Pfast test` |
| PC 页面 | `pnpm exec vitest run <路径>` | 检查 typecheck、lint、默认测试及真实后端的 `pnpm test:smoke` |
| 应用与原生插件 | 业务适配器契约、失败分支与卸载行为 | 按平台编译并在真机或模拟器走完生命周期。假桩不能证明原生实现 |
| 分层、鉴权、网关、WS、数据库或跨服务 | 在真实边界重放请求 | 涉及部署或迁移时验证容器、空库冷启动和真实接口。涉及浏览器时核对网络、控制台和 WS OPEN |
| 测试配置、Profile、构建或 lint | 先验证改动路径 | 再跑默认入口，记录实际执行的用例数，区分跳过与通过 |

## 选择能推翻实现的用例

- 异步覆盖乱序、过期回包、组件销毁、重复提交、同步抛错。手势覆盖系统打断和 touchcancel。
- 集合或表单覆盖空值、全禁用、越界、稳定标识与重排。解析覆盖数字零和空串、正则状态、Unicode 代理对。
- 生产序列化使用仓内真实映射器，例如 `TestJson.prodObjectMapper()`。检查小整数、最大安全整数及其相邻值、大 Long、枚举和错误信封。核对 `ProdJacksonTestGuardTest` 是否适用。
- 通过真实 API 构造隔离数据，按需复用隔离登录态。用角色、标签和自动重试断言替代固定延时。对照实时 OpenAPI 或 DTO 核验前端契约。

## 风险与永久守卫

检查仓中实际存在的迁移基线、保留字、分页与索引、构造器、权限按钮、样式作用域和构建产物守卫。对可重复的运行时缺陷补能先红后绿的契约、AST 或浏览器回归用例。

高风险变异检查从项目配置读取目标类和阈值。Boot 可定位 `WsTicketService`、`WsHandshakeInterceptor`、`TenantPackageModules`、`JdbcUrlValidator`、`RequestBodyCacheFilter`。PC 可检查 `error.ts`、`lang.ts` 和 Stryker 配置。记录存活变异体及测试强度，排除源码读取断言与插桩冲突。缺工具或环境时明确标为待验证。
