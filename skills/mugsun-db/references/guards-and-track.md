# 守卫范围与埋点库迁移

## 先判定版本和适用范围

核对 `db/RELEASED-*.sha256`、HEAD、暂存区、工作树和 Java 迁移。README 可能滞后，清单最后版本也可能小于仓库最大号。
主库 Java 目录 `mugsun-boot-core/src/main/java/db/migration/` 的 V17 与 SQL 共用 V 编号。T4 见下文。两者含非事务 CONCURRENTLY，不并入基线。
本仓已发布基线只读。主库保留 V1__baseline.sql，埋点库保留 T1__baseline.sql。文件必须平铺，描述用小写字母、数字、下划线，版本用单段整数。

## 守卫能证明什么

Java 测试位于 core 模块的 `src/test/java/com/mugsun/boot/db/`，HighVolumeIndexGuardTest 在相邻 security 包。Python 测试在 `scripts/ci/`。

| 守卫 | 实际范围 | 新增脚本还要查 |
| --- | --- | --- |
| SingleBaselineMigrationGuardTest | 每组目录基线、平铺、文件名、整数版本去重及集合相等，v1.1.0 摘要锚点、T6。按 pom 与目录判定 track | 不验新脚本语义或 Java 占号 |
| SqlReservedWordGuardTest | 主库六目录与 track 双目录 SQL 的 CREATE TABLE 和 ALTER ADD 名称。每目录至少解析 100 / 17 张表 | 正则识别有限，不能替代引擎语法检查 |
| ColumnCapacityGuardTest | 口令和密文样例、V1 五个指定字段的类型、非空和宽度以及 Oracle V1 禁式 | 逐个查增量列及两种空串默认顺序 |
| UniqueIndexDeleteFlagMigrationTest | V1 七个指定索引、部分唯一和 CASE 表达式，含手机号条件 | 新索引逐列核对条件并测软删除复用 |
| OpenGaussMigrationBanTest | 文件型 classpath 扫描 OG 禁用加列语法，非文件回退基线，另验日志链 DO 段 | 不检查唯一谓词 |
| HighVolumeIndexGuardTest | 六方言 V1 指定高频等索引及建表、加列顺序 | 不审新增索引或执行计划 |
| SqlServerForUpdateGuardTest | core、AI、GIS 生产 Java AST 禁裸调 `.forUpdate()`，用 `RuntimeSql.lockRow(DbDialects.current(), ...)` | Java 侧约束，不扫描迁移 |
| test_migration_guard.py | 临时 Git 仓回归发布守卫、基准解析、标签和清单 | 不能代替当前仓实际发布检查 |
| test_mysql_migration_guard.py | 主库 V 文件名与 PG 对齐、部分 PG 残留和字面量污染 | 不证明 CASE 唯一语义，不覆盖 T |
| test_og_migration_ban.py | 扫描 OG SQL，验证 lite V8 及转换器加列处理 | 不验证过滤条件或可执行性 |

保留字以 Java 的 RESERVED_WORDS 为准。仅豁免 `flow_user.type` 与 `undo_log.context`，引号不能豁免自有名称。示例分组如下。

- DM / Oracle 风险词包括 context、size、level、access、uid、mode、resource、comment、session。
- MySQL 和通用词包括 release、order、group、key、value、rank、system、describe、condition、type、user、domain、index、date、time、int。

删改脚本先 `mvn clean`。从仓库根按需运行 Java 守卫及 本技能入口 SKILL.md「验收与交付」中列出 的 Python 三套回归。静态检查不能证明所有方言语义一致。

```bash
mvn -pl mugsun-boot-core -am -Dsurefire.failIfNoSpecifiedTests=false \
  -Dtest=SingleBaselineMigrationGuardTest,SqlReservedWordGuardTest,ColumnCapacityGuardTest,UniqueIndexDeleteFlagMigrationTest,OpenGaussMigrationBanTest,HighVolumeIndexGuardTest,SqlServerForUpdateGuardTest test
```

## 发布清单

本地只比较 HEAD 以来的工作树差异。脚本要求可达的基准，空值会失败。

```bash
BASE_SHA=$(git rev-parse HEAD) scripts/check-released-migrations.sh
```

CI 取完整历史、主分支和标签。设置 EVENT_NAME。PR 传 PR_BASE_SHA，主分支 push 传 REF_NAME 和 PUSH_BEFORE，其他分支或手动运行传 REF_NAME 并与 origin/main 求 merge-base。解析失败立即停止。

```bash
base=$(scripts/ci/resolve-migration-base.sh) || exit 1
CI=true BASE_SHA="$base" scripts/check-released-migrations.sh
```

脚本当前读取 `db/RELEASED-0.2.sha256`。核对只追加、路径和 SHA-256。清单声明 `# release-tag: v1.1.0` 时须有可信对应标签，CI 或首次登记缺标签会失败。本地已有登记时可能跳过标签回溯。缺失应补齐历史，不要删除声明。仅发版时用 `scripts/check-released-migrations.sh --print <文件...>` 生成追加行。

## T 系列独立流程

1. 对比 `mugsun-boot-track/src/main/resources/db/track/migration{,-mysql}/` 两组 T 文件，以及 `mugsun-boot-track/src/main/java/db/track/migration/T4__track_event_timeline_index_partitions.java`。T4 在 PG 事务外建分区索引，MySQL 不造同号占位。
2. 本次快照含 T1、T5、T6、T7，另有 Java T4，所以下一个是 T8。每次重新求最大号，勿按旧 README 截止在 T6。先在 migration/ 写 PG，再手工在 db/track/migration-mysql/ 同步同号同名文件，禁用主库 V 转换器。
3. PG 是运行库，验证空库和旧版升级、分区与索引、播种及读写。升级按需暂停消费者和清理任务，只补未执行版本。MySQL 仅做结构对照，核对列宽、默认值、索引和主键，勿当作可写埋点后端。
4. 分别对齐两套文件集合，说明方言差异、测试结果与发版登记范围。不要把 T 与 V 合并排序。
