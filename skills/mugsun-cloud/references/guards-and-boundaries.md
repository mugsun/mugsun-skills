# 守卫、证据与适用范围

测试路径按「模块/src/test/java/com/mugsun/cloud/ + 包目录 + 类名.java」拼接。
按任务选测试。源码扫描、Spring 上下文与真实请求的证据范围不同。

## mugsun-cloud-rpc

| 包目录与测试 | 能发现什么 | 仍需手工或补测 |
| --- | --- | --- |
| common/inner/InnerMappingGuardTest | 启动映射、精确路径、缺少 @Inner、通配路径 | 以样例控制器运行，不会自动实例化所有域的新控制器 |
| common/inner/InnerCallerPolicyCompletenessTest | 枚举 InnerPaths 的公开静态常量，要求策略存在、调用方非空且合法 | 路径字面量不在枚举中，逐项核对业务所需的最小集合 |
| rpc/http/HttpFallbackCoverageGuardTest | 生产客户端与 Fallback 各 12 个、抽象降级基类、wrap、动词和路径唯一 | 解析常量和字面量，未验证每个方法的降级语义。先编译 API |
| rpc/NoLegacyInnerClientGuardTest | 扫描遗留 RPC 与 OpenFeign 引用 | 依赖图还要过 Maven Enforcer |

优先扩展现有客户端。确需新增客户端时，审查服务边界、实现、降级及装配，再同步精确数量断言。
禁止通过改名、调整扫描范围或降低断言规避检查。

## mugsun-cloud-common

| 包目录与测试 | 适用范围 |
| --- | --- |
| common/CommonLayerPurityTest | 主源码 ≤84、无 Mapper 与 @Table、API 无 common 依赖 |
| common/NoIoInsideTransactionGuardTest | track 回放、auth 清理、resource 反馈清理、日志分区、六方言裸 FOR UPDATE。新路径需单独评审 |
| datasource/ReadOnlyAnnotationGuardTest | 只读方法与强一致路径、写事务冲突 |
| common/EndpointSecurityPolicyAuditTest | EndpointSecurityPolicies 覆盖路由及 /system 分类、鉴权与公开标记。不能证明内部签名或策略 |
| tenant/AppTenantGuardTest | App 租户状态、请求头匹配、登录登出与账号上下文。不能替代内部租户拒绝用例 |
| common/db/DomainMigrationGuardTest | 七域六方言、tx 模板和 track 两方言的精确迁移文件集合 |
| common/db/SqlReservedWordGuardTest | SQL 保留字检查 |

## 构建与边界

- 根 POM 的九个直接模块继续聚合出 26 个项目。JDK 25。contracts-zero-framework-deps、
  api-forbid-cloud-common、common-forbid-domain-heavy-deps 在对应模块的 POM 中。
- 根 POM 含 ban-openfeign、ban-bcprov-jdk15on、ban-jackson2-autoconfigure、
  ban-druid-starter、ban-internalized-micro-deps。正常构建通过与负向探针通过要分开报告。
- 需要验证依赖禁令时用 `bash scripts/check-banned-dependencies.sh -o`。脚本共 16 项，含正向对照。
  方言和事务配置用 `mvn -B validate -Pkingbase,dameng,mysql,oracle,sqlserver,seata`。
  根 profile 有 coverage、mutation。fast 位于 gateway。提交前按影响执行 `mvn -B verify`。
- `mugsun-boot` 面向单体的主库、权限菜单和依赖建议。Cloud 内部查询不生成菜单或开放路由，
  内部 RPC 使用 Spring 7 `@HttpExchange`，禁用 OpenFeign。公共控制器仍须遵循本域鉴权和端点分类。
- 修改网关时复用 RequestPaths、PathGuard、ClientViewResolver 与 IpRanges。
  仅 ClientAddressFilter 写转发头，保持 WebSocket 兼容。Cell 选实例先于灰度泳道。

## R02 跨跳预算与总时限

根 `CHANGELOG.md` 第 22、50 行。以下 RPC 路径相对于
`mugsun-cloud-rpc/src/main/java/com/mugsun/cloud/`，common 路径相对于
`mugsun-cloud-common/src/main/java/com/mugsun/cloud/`。测试把 main 换为 test。

- RPC 的 `common/inner/InnerProtocol.java` 定义 X-Mugsun-Inner-Deadline。
  `common/inner/InnerDeadline.java` 用 ScopedValue 保存单调时限，嵌套时只能收紧，退出恢复。
- `common/inner/InnerRequestFilter.java` 的 callerDeadline 从到达时开始计 Wait，受长读超时上限约束。
  有效的绝对时间用当前时钟换算剩余毫秒，再取较早截止点。不能重复扣除已经经过的时间。
  缺失或非法绝对头回退有效 Wait，两者都无效时保留旧版无调用方预算的行为。
- `rpc/http/MugsunZeroTrustSigningInterceptor.java` 按父级预算与本地读超时的较小值计算总时限。
  发现实例、签名、发送和读响应体共享预算。发送前再裁剪连接、读取超时并写入 Wait 与 Deadline。
- common 的 `common/inner/InnerQueryTimeout.java` 与 `common/inner/InnerJdbcTimeoutPostProcessor.java`
  分别保护 MyBatis 与 JDBC。耗尽时停止新 SQL 或已准备语句的执行，保留更短的既有时限，超时映射为 504。

| 模块与测试路径 | 重点方法 |
| --- | --- |
| rpc · common/inner/InnerDeadlineTest | nestedDeadlineOnlyTightensAndRestoresOnException |
| rpc · common/inner/InnerSecurityEnhancementTest | deadlineHeaderClampsWithoutWideningAndAbsentHeaderFallsBack、expiredDeadlineReturnsGatewayTimeoutBeforeController |
| rpc · rpc/http/MugsunHttpZeroTrustTest | signingConsumesTheBudgetBeforeSendingAndClipsBothTimeouts、blockedSendUsesOnlyRemainingBudgetAndClosesLateResponse |
| rpc · rpc/concurrent/ScopedParallelFanOutTest | rejectsZeroAndExpiredBudgetsAndHonoursParent |
| common · common/inner/InnerRequestFilterTest | withoutAUsableWaitHeaderTheCallRunsWithoutADeadline、theDeadlineIsForgottenEvenWhenTheEndpointFails |
| common · common/inner/InnerLoopbackTest | theOtherSideKnowsHowLongTheCallerWillWait |
| common · common/inner/InnerQueryTimeoutTest | expiredBudgetRejectsPreparationAndExecutionAndMapsToGatewayTimeout |
| common · common/inner/InnerJdbcTimeoutPostProcessorTest | expiredBudgetRejectsNewAndPreviouslyPreparedSqlButStillCloses |

## R09 对象存储连接

`docs/architecture.md` 第 4.1 节的 R09 约束对象存储访问。
MinIO 与 S3 兼容存储每次建连解析时使用 OutboundUrlValidator.resolveSafe，覆盖桶子域。
只连接通过校验的地址，保留原主机名用于 TLS、SNI、SigV4，禁用代理与重定向。
阿里云 OSS SDK 有连接时解析限制，保留端点校验、关闭重定向和网络出口限制。
相关行为测试见
`mugsun-cloud-services/mugsun-cloud-resource/src/test/java/com/mugsun/cloud/system/service/OssServiceTest.java`。

根 `CHANGELOG.md` 第 40–41 行。校验器位于
`mugsun-cloud-common/src/main/java/com/mugsun/cloud/security/OutboundUrlValidator.java`。
连接策略位于 `mugsun-cloud-services/mugsun-cloud-resource/src/main/java/com/mugsun/cloud/system/service/OssService.java`。
核对 OssServiceTest 的 virtualHostLookupReturnsOnlyTheValidatedAnswersAndRejectsMixedNetworks、
defaultMinioClientRejectsRebindingAfterConfigurationValidation 和
actualSdkConnectsToAllowedAddressWithOriginalHostAndNoSecondLookup。

## 验证 R02 和 R09

在 JDK 25 下从根目录执行。核对各测试类实际出现在输出中。

```bash
deadline=InnerDeadlineTest,InnerSecurityEnhancementTest,MugsunHttpZeroTrustTest,InnerControllerDispatchRegressionTest,ScopedParallelFanOutTest
sql=InnerRequestFilterTest,InnerLoopbackTest,InnerQueryTimeoutTest,InnerJdbcTimeoutPostProcessorTest
mvn -B -pl mugsun-cloud-rpc,mugsun-cloud-common -am test -Dtest="$deadline,$sql" -Dsurefire.failIfNoSpecifiedTests=false
mvn -B -pl mugsun-cloud-services/mugsun-cloud-resource -am test -Dtest=OssServiceTest -Dsurefire.failIfNoSpecifiedTests=false
```

## 按影响选验证

从仓库根执行。确认 `mvn -version` 使用 JDK 25。下例覆盖日志域，替换为真实模块和用例。
本机有仓库约定的重型任务排队脚本时，按 AGENTS.md 排队。

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home && export PATH="$JAVA_HOME/bin:$PATH"
mvn -version
modules=mugsun-cloud-rpc,mugsun-cloud-api/mugsun-cloud-log-api,mugsun-cloud-services/mugsun-cloud-log
rpc=InnerMappingGuardTest,InnerCallerPolicyCompletenessTest,HttpFallbackCoverageGuardTest,NoLegacyInnerClientGuardTest
common=CommonLayerPurityTest,ReadOnlyAnnotationGuardTest,NoIoInsideTransactionGuardTest,EndpointSecurityPolicyAuditTest,AppTenantGuardTest
log=LogFallbackTest,LogApiAutoConfigurationTest,RemoteWorkbenchLogPortTest,WorkbenchLogEndpointTest
mvn -B -pl "$modules" -am test -Dtest="$rpc,$common,$log" -Dsurefire.failIfNoSpecifiedTests=false
mvn -B -pl mugsun-cloud-cell -am test -Dtest=CellApplicationBootstrapTest,ApiAutoConfigurationOrderingTest -Dsurefire.failIfNoSpecifiedTests=false
python3 scripts/check_domain_db_isolation.py --all-dialects
mvn -B -pl mugsun-cloud-common -am test -Dtest=DomainMigrationGuardTest,SqlReservedWordGuardTest -Dsurefire.failIfNoSpecifiedTests=false
```

- 将本次新增的提供端、调用端、降级及幂等测试加入选择器。逐个核对实际运行的类和计数。
- `-am` 会构建上游。按首个失败模块区分依赖解析、编译、测试与服务未实际执行。
