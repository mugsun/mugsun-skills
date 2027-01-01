# 单体后端守卫矩阵

按测试类名定位当前实现。以下命令从仓库根运行。

| 守卫或单测 | 实施要求和覆盖范围 |
| --- | --- |
| PageBoundsGuardTest · PaginatePageSizeGuardTest | 引入 `com.mugsun.boot.common.web.PageBounds`。直接写 `mapper.paginate(PageBounds.num(pageNum), PageBounds.size(pageSize), query)`。页码至少 1，默认大小范围 1–500。请求默认值不能限制用户输入。 |
| AuthAndModuleGateCompletenessGuardTest · TenantSurfaceGuardTest | MVC 入口显式校验登录和权限，分类每个 /system 前缀。可选模块还需匹配 ModuleGateConfig。套餐规则见下节。 |
| TenantPackageModulesTest | 覆盖已有路径、共享前缀及辅助接口等特例。新增前缀须补 API、菜单名称及相似路径反例。 |
| ModuleRouteGuardTest（server） | 自检 RouterFunction 展平和可选模块、MCP 路由边界，不能验证普通 MVC 路由是否登记套餐。 |
| ServiceExceptionI18nGuardTest · *I18nBundleTest | `com.mugsun.core.tool.exception.ServiceException` 使用中文提示。逐字逐标点在所属模块 `src/main/resources/i18n/mugsun-boot*_en.properties` 配英文，core 为 `mugsun-boot_en.properties`。检查源码引用、跨模块重复、英文及占位符一致性。带参用 `com.mugsun.core.i18n.message.I18n` 的 get。 |
| ReadOnlyAnnotationGuardTest | `com.mugsun.core.datasource.ReadOnly` 只标可分流的查询方法。禁止类级、与可写事务重叠、强一致认证、锁、序号、配额、审计链和 Outbox 等路径。保存前校验留主库。 |
| SpringComponentConstructorGuardTest · SpringComponentConstructorAllModulesGuardTest（server） | 优先单构造器。多构造器 Spring Bean 的主注入构造器加 `org.springframework.beans.factory.annotation.Autowired`，含为测试新增的重载。 |
| ProdJacksonTestGuardTest | auth、websocket、tenant、oauth、security 单测用 `com.mugsun.boot.support.TestJson.prodJsonMapper()`，返回 `tools.jackson.databind.json.JsonMapper`。避免裸建 ObjectMapper 或 JsonMapper.builder()。 |
| 业务权限单测和真实库验证 | `com.mugsun.boot.datascope` 下 DataScope、DataScopeTables、DataScopeContext 分别负责查询切面、表注册、作用域。验证越权更新、删除及伪造归属。通用守卫不证明写权限。 |
| NoStorageIoInTransactionGuardTest | `org.springframework.transaction.annotation.Transactional` 或 TransactionTemplate.execute/executeWithoutResult 内不得直接调用 FileStorageService 的 upload/download/delete/exists 或 TrackReplayStorage 的 save/load/deleteBlock。短事务预留、事务外 I/O、短事务核验，或用有效代理的 Propagation.NOT_SUPPORTED。 |
| VirtualThreadPinningGuardTest | 仅检查 OperationLogService、OssService、JobController、MailNotifyChannel 的阻塞临界区，要求 `java.util.concurrent.locks.ReentrantLock`，禁止 synchronized。其他类同样注意阻塞，finally 解锁。 |
| SingleBaselineMigrationGuardTest · SqlReservedWordGuardTest · ColumnCapacityGuardTest · HighVolumeIndexGuardTest | 保留根级 V1/T1 单基线和段头，允许后续递增版本，禁止重复版本、散落子目录或修改已发布历史。核保留字、特定字段容量和索引，勿推断所有列都需 255。 |
| DomainModuleBoundaryGuardTest · ProtectedTableGuardTest · RepoCleanlinessGuardTest | 避免跨域直连 Mapper 与基础层反向依赖，核对受保护表及仓库清洁规则。 |

## 套餐路径

- 在 `com.mugsun.boot.tenant.TenantPackageModules` 静态块登记普通租户业务，例如
  `GATED.put("/system/work-order", Set.of("WorkOrder"));`。左侧为 Controller 前缀，右侧是 PC 路由 name 集合。
  任一名称被套餐授权即可。路由名区分大小写，不能填权限码、组件路径或菜单 id。
- GATED 有序。gatedRouteNames 先排除共享路径和末段 select、code-select、batch、tree、lazy-tree，
  再取首个整段匹配（路径等于前缀或以该前缀加 / 开头）。具体前缀放在宽泛前缀之前，写口勿用辅助后缀。
- isClassified 也认可 PLATFORM_ONLY_PREFIXES、PLATFORM_WRITE_PREFIXES、PLATFORM_TENANT_WRITE_PREFIXES。
  按真实平台语义分类，不借平台名单或 EndpointSecurityPolicies 的已审豁免过关。
- 验证 isClassified(prefix)、gatedRouteNames(prefix + "/page") 及写口。gatedMenuRouteNames(menuPath)
  另有别名和特殊根转换，普通同路径菜单回落到 gatedRouteNames。路径不同需核对映射并补测试。

## 回归命令

将 WorkOrderServiceTest 替换为业务测试，保留筛选参数引号以兼容 zsh。
全量 *GuardTest 包括 OperLogChainGuardTest。该类继承带 integration 标签的 AbstractIntegrationTest，
需要可用的 Docker 与 Testcontainers。先用 docker version 核对服务端。无守护进程时，单独报告该阻塞，
另跑明确排除这一个类的回归，不能据此宣称全量通过。

```sh
mvn -B -pl mugsun-boot-core test-compile
mvn -B -pl mugsun-boot-core test '-Dtest=WorkOrderServiceTest,*GuardTest,*I18nBundleTest,TenantPackageModules*Test'
# 仅在缺 Docker 时单列其余守卫结果
mvn -B -pl mugsun-boot-core test '-Dtest=WorkOrderServiceTest,*GuardTest,!OperLogChainGuardTest,*I18nBundleTest,TenantPackageModules*Test'
mvn -B -pl mugsun-boot-core,mugsun-boot-server -am test-compile
mvn -B -pl mugsun-boot-core,mugsun-boot-server -am test '-Dtest=ModuleRouteGuardTest,SpringComponentConstructorAllModulesGuardTest' -Dsurefire.failIfNoSpecifiedTests=false
```

最后一个开关仅处理上游无匹配测试，须核实 server 两个测试类均实际运行。涉及 SQL 时检查
`db/RELEASED-0.2.sha256` 和 Java 迁移（含 V17、T4），按实际可达基准运行
`scripts/check-released-migrations.sh "$BASE_SHA"`。主库六方言同号，埋点库独立 T 序列。
发版时追加清单，CI 基准不能用工作树自比替代。
