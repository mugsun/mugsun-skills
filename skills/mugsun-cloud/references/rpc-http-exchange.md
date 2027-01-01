# Spring 7 内部 RPC

## 从工作台统计追踪一条真链路

下表中 J 表示各模块的 `src/main/java/com/mugsun/cloud/`。路径均从仓库根拼接。

| 模块 | J 下的文件 | 核对项 |
| --- | --- | --- |
| mugsun-cloud-services/mugsun-cloud-system | `workbench/WorkbenchController.java` | 业务侧依赖 WorkbenchLogPort |
| mugsun-cloud-contracts | `log/spi/WorkbenchLogPort.java`、`log/spi/WorkbenchLogs.java` | overview 与纯 JDK Request、响应 |
| mugsun-cloud-api/mugsun-cloud-log-api | `api/log/RemoteWorkbenchLogPort.java` | 将租户与 client.workbench 调用放在同一作用域 |
| 同一 API | `api/log/LogHttpClient.java`、`api/log/LogFallback.java` | 对称增加方法，签名与返回类型一致 |
| 同一 API | `api/log/LogApiAutoConfiguration.java` | 工厂、降级包装、端口条件装配 |
| mugsun-cloud-rpc | `common/inner/InnerPaths.java`、`common/inner/DefaultInnerCallerPolicy.java` | LOG_WORKBENCH 与 mugsun-system |
| mugsun-cloud-services/mugsun-cloud-log | `log/WorkbenchLogEndpoint.java`、`log/LocalWorkbenchLogPort.java` | 提供端薄映射与本地业务实现 |

## 修改顺序

1. 在 RPC 模块的 `common/inner/` 添加 public static final String 精确路径。
   在策略 exact 表登记相同常量及最少的业务服务名。检查服务名与模块名差别。
2. 检查 `common/inner/InnerRequestFilter.java` 的入口约束。仅接受 POST 与 JSON，禁止查询串。
   客户端使用 `@PostExchange(InnerPaths.LOG_WORKBENCH)`，服务端用 `@PostMapping`。
   GET 即使通过静态守卫和直接方法调用，也会被过滤器以 405 拒绝。查询串返回 400，非 JSON 返回 415。
   双方核对请求体、可空性和返回值。
   不要把 API 内部类型引入 contracts。内部接口不套用单体菜单、按钮权限和统一响应包装模板。
3. 搜索所有实现、匿名类、测试替身。LogFallback 返回一个匿名 LogHttpClient。
   新增抽象方法会先触发 javac 错误。遵循相邻的 logDegraded 和 propagateFailure 模式。
   单测区分真实空结果、不可用与 ServiceException 透传。
4. 提供端在类上标 `@Hidden`、`@RestController`、`@Inner(allowedCallers = "mugsun-system")`。
   例中的服务仅适用于这个业务。禁止通配路径、用户令牌转发、StpUtil 和 @DataScope。
   先校验作用域再访问数据库。用参数绑定，保证查询本身带有正确租户条件。
5. `mugsun-cloud-common` 的 `tenant/TenantContext.java` 中 resolveTenantIds() 在缺失上下文时抛错，
   显式全域时可能返回 null。current() 无法区分二者。单租户能力必须拒绝两种情形。
   工作台的空租户分支涉及平台权限，禁止照抄到普通租户查询。
6. 远端经 `common/inner/InnerTenantScope.java` 的 execute 设定合法租户。
   crossTenant 仅供经授权的跨租户操作。提供端也要做对应的权限检查。
7. LogApiAutoConfiguration 用 MugsunHttpClientFactory.create 创建客户端，
   用 InnerCallFallback.wrap 包装，并用 @ConditionalOnMissingBean(WorkbenchLogPort.class)
   让已有本地实现优先。Cell 的 LocalWorkbenchLogPort 不经过 HTTP 控制器，
   将业务校验放在两条链路都能执行的位置。

## 无参数单租户查询的最小闭环

- 在 WorkbenchLogPort 增加无租户参数的方法和空请求 record。空 JSON 不携带身份，避免调用者指定其他租户。
- 检查所有实现和测试替身。LogApiAutoConfigurationTest 中原有的双参数 lambda 需要改为端口 mock。
- 远端从 InnerTenantScope.currentTenant() 取租户，拒绝缺失、空白或 ALL 后再 execute。
  API 用可空的 Long 接收响应，明确拒绝 null。保留真实 0，异常走 propagateFailure。
- 本地服务统一通过 TenantContext.resolveTenantIds() 确认单一租户。控制器只委托本地服务。
  查询绑定 tenant_id，按业务核对逻辑删除与状态口径。统计所有登录记录与只统计成功的趋势不同。
- 用 RemoteWorkbenchLogPortTest 检查 Spring 客户端的路径、POST、JSON、请求体和数值解码。
  WorkbenchLogEndpointTest 用 MVC 验证接收与委托，用 H2 验证多租户、已删除行和空结果。
  测试替身不能证明真实网络签名握手。调用权限、签名与超时另跑 RPC 守卫。

## 出错时分层定位

RPC 模块 J 下的 `rpc/http/` 包含 MugsunHttpClientFactory、MugsunHttpContextInterceptor、
MugsunZeroTrustSigningInterceptor、JdkInnerHttpTransport、InnerControllerExceptionAdvice 和
MugsunHttpErrorHandler。服务端的 InnerMappingGuard 与 InnerRequestFilter 位于 `common/inner/`。

- 使用工厂既有的上下文、租户校验、请求签名、nonce、响应验签、读取上限和可选 mTLS。
- 已签名的业务 422 由 MugsunHttpErrorHandler 还原为 ServiceException。
  AGENTS.md 第 81 行提到的 MugsunFeignErrorDecoder 与当前实现不符。
- 查询不可用先区分租户、策略、路由和传输失败。沿用 InnerRpcErrors 的分类。
- 在 `mugsun-cloud-api/mugsun-cloud-log-api/src/test/java/com/mugsun/cloud/api/log/`
  参考 LogFallbackTest、LogApiAutoConfigurationTest，再补新方法专属断言。
- 直接调用控制器只能证明 Java 分支与查询交互。另测 HTTP 动词、路径、绑定、允许调用方及拒绝语义。
  需要证明实际链路时，增加经过真实工厂、签名过滤器及提供端的集成测试。

## 增加内部查询

1. 搜索相邻的 `InnerPaths` 常量。内部请求只接受 POST、JSON、无查询串。只读查询也遵循该协议。
2. 同时改 `InnerPaths` 和 `DefaultInnerCallerPolicy`，登记实际调用服务的最小集合。
3. 在既有 `@HttpExchange` 接口上用 `@PostExchange`，提供端用 `@PostMapping`。共用路径常量和请求类型。
   无参数查询使用空请求 record 与 `@RequestBody` 传 `{}`。同步实现对应 Fallback。
   保留业务异常。服务不可用时不能伪造成功、零条记录或空集合。
4. 在数据所有域用 `@Hidden @RestController @Inner(allowedCallers = ...)` 暴露精确映射。
   从已验证上下文取租户。单租户查询拒绝缺失及全域上下文。禁止信任请求体指定的租户。
5. 复用已有 SPI。需要新增能力时同步更新 contracts、远程适配器、本地实现和自动配置。
   调用方注入端口。远端以 `InnerTenantScope.execute` 绑定租户。跨租户须有明确授权依据。
6. 仅在允许副本延迟的查询方法使用 `@ReadOnly`。认证、锁、配额、序号、链头和写事务保持强一致。
7. 查找 SPI 的实现、匿名类和 lambda 替身。第二个抽象方法会让原来的函数式接口失去 lambda 兼容性。
8. 验证作用域、POST 线路、真实零值、空响应、业务异常和依赖不可用。确认同进程走本地实现。
9. 保留 R02 跨跳时限。涉及对象存储时核对 R09 连接时解析与重定向限制。具体用例见守卫参考。

路径字面量可能通过现有检查。逐项核对常量、策略、注解、调用方及实际 Bean。
不要为了让测试变绿修改安全策略范围、客户端计数或扫描条件。
