# Cell、分域数据库与事务

## 两种运行方式

`mugsun-cloud-cell/pom.xml` 将五个核心服务作为依赖。同进程复用本地 SPI。
独立部署时，调用方依赖 contracts 端口和 API 自动配置，数据只由所有域读写。

- 入口见 `mugsun-cloud-cell/src/main/java/com/mugsun/cloud/cell/CellMultiDomainFlywayMigrator.java`。
  按 system → auth → log → resource → flow 顺序，以 MigrationLock 迁移共享 schema。
  每域使用 `flyway_schema_history_<domain>`，非空 schema 从基线 0 开始。
  缺目录或没有有效迁移应排查打包、方言探测与位置，禁止跳过迁移强行启动。
- 测试位于 `mugsun-cloud-cell/src/test/java/com/mugsun/cloud/cell/`。
  参考 CellApplicationBootstrapTest.localLogSpiWinsOverRemoteAdaptersInSameProcess，
  断言端口只有一个 Bean、类型为本地实现且远程实现退让。
  再通过该端口执行新方法，断言本地查询结果及 HTTP 客户端零交互。
  对称地在 LogApiAutoConfigurationTest 检查 split 装配远程端口且实际调用客户端。
  Cell 不经过 HTTP 过滤器，必须在本地服务拒绝缺失或全域租户，再执行 SQL。
  ApiAutoConfigurationOrderingTest.rpcFactoryPrecedesAllApiConditions 检查工厂顺序。
  真实 PostgreSQL 另有 CellRealPostgresFlywayIT，单元测试不能替代真实迁移。

## 加表或改列

| 所有域 | 模块 | src/main/resources 下的目录 |
| --- | --- | --- |
| auth | mugsun-cloud-auth | db/migration{,-mysql,-dm,-og,-oracle,-sqlserver}/auth/ |
| system、log、resource、flow、ai、gis | mugsun-cloud-services/mugsun-cloud-<domain> | db/migration{,-mysql,-dm,-og,-oracle,-sqlserver}/<domain>/ |
| track | mugsun-cloud-services/mugsun-cloud-track | db/track/migration{,-mysql}/ |

1. 查 `scripts/split-db-ownership.json`，核对实际迁移目录和最新文件。主域是 V，track 是 T。
   快照已有 system V5、log V4、auth/resource/ai V3 和 track T6、T7。切勿统一从 V3 起步。
2. 保留已发布的 V1、V2、T1、T5 等原文件。以同名增量同步所有适用方言和索引。
   复核租户列、唯一性范围、Oracle 空串、标识符和保留字。禁止跨域外键和联表。
3. 主域在 domains.<domain>.incremental 中以文件名登记新建表数组，track 用其独立清单。
   只改列或索引也登记空数组。tables 保留基线。txTables 单列共享的
   undo_log、sys_tx_outbox、sys_tx_processed_event，禁止当作业务表重复分配。
4. 同步 `mugsun-cloud-common/src/test/java/com/mugsun/cloud/common/db/DomainMigrationGuardTest.java`
   的 migrations(domain) 或 TRACK_FILES。跟随实际 DDL 扩展精确清单，保留负例和严格相等断言。
5. 运行 `python3 scripts/check_domain_db_isolation.py --all-dialects`。
   check_incremental 比对新增表与清单。一起运行 DomainMigrationGuardTest 和 SqlReservedWordGuardTest。
   核心域还应验证同 schema 下其他域历史及现有数据不受影响。

## 发布与消费

以下相对路径使用各模块的 `src/main/java/com/mugsun/cloud/` 为根。

- contracts 的 `event/DomainEventTopics.java`、`event/FeedbackDeletedEvent.java` 给出主题和事件契约。
- system 的 `system/event/DomainEventPublisher.java` 在关键路径要求 OutboxTemplate 存在。
  参考 `feedback/FeedbackController.java`，确保本地写入与 enqueue 共享事务，入队失败应回滚。
- common 的 `common/config/CloudInfrastructureConfig.java` 使用 JdbcProcessedEventStore 装配
  IdempotentConsumerGuard。数据库消费时用 @MqListener 和本地事务，保证去重与业务效果原子提交。
- resource 的 `resource/event/ResourceDomainEventConsumer.java` 有两种边界。
  数据库操作可放事务。onFeedbackDeleted 涉及跨服务认领及对象存储，禁止给整个监听器加事务。
  只把本地变更和幂等记录包入短事务。外部清理按提交结果确认或可靠重试。
- 核对事件标识、消费组、租户、失败重投与死信回放。检查重复投递不会重复生效。
  运维入口为 `/system/cloud/outbox/summary`、`/system/cloud/outbox/replay`。
- `mugsun-cloud-common/pom.xml` 默认依赖 mugsun-starter-tx。
  只有确定需要 AT/XA 时才同时选择构建 profile `-Pseata` 和运行设置 `MUGSUN_SEATA_ENABLED=true`。
  默认值见 `mugsun-cloud-common/src/main/resources/mugsun-cloud-defaults.yml`。

## 增加领域表

1. 查 `scripts/split-db-ownership.json` 的域、既有表和增量清单。确认是否按租户隔离。
2. 查本域最新迁移和 `DomainMigrationGuardTest`。选下一未用版本，保留已发布迁移。
3. 主域六方言同号新增 V 脚本。track 独立库两方言同号新增 T 脚本。
4. 同步清单 incremental 和 Java 守卫的精确文件列表。已有表与增量表分开登记。
5. 在本域实现实体和 Mapper。验证 split 归属、Cell 共享 schema 的表名及索引冲突。
6. 运行隔离脚本和数据库守卫。实际 DDL 还需在相关数据库上验证升级与空库迁移。

## 增加跨域状态联动

1. 在 contracts 定义事件、主题、稳定事件标识和租户语义。检查重复及乱序影响。
2. 在业务本地事务中通过域发布器和 `OutboxTemplate.enqueue` 写入 `sys_tx_outbox`。
3. 由 Relay 投递。消费者把幂等登记和业务数据库变更放入同一本地事务。
4. 跨服务认领、外部对象删除与耗时 I/O 放在事务外。按现有流程设计失败重试和确认时机。
5. 覆盖回滚无事件、重复投递、处理失败重试、租户隔离。Seata 仅用于明确要求的 AT/XA。

## 验证 split 与 Cell

- split 检查工厂、包装后的客户端、远程 Bean 及调用方注入。确认没有直接依赖提供方实现。
- Cell 检查本地 SPI 唯一胜出，远程适配器退让。不能用 HTTP 回调同一进程。
- 若新增端口，给该端口补本地优先断言。现有 Cell 测试只证明它们明确覆盖的绑定。
