---
name: mugsun-db
description: 在 mugsun-boot 里改数据库层：Flyway 六方言同号迁移（PG/MySQL/达梦/openGauss/Oracle/SQL Server）、跨库保留字禁表、Oracle 空串铁律、口令与密文列宽、公共列、tenant_id、租户内唯一键与索引命名，只管数据库层不设计实体。当用户说「写迁移」「加一列」「改表结构」「加个索引」「唯一键怎么定」「多库方言」时使用。
---

# mugsun-db：六方言多数据库 SQL 与迁移

## 触发词

写迁移、新建迁移、加一列、新增字段、改表结构、加索引、唯一键、Flyway、六方言、多数据库、保留字、mugsun-db。

## 必问参数

动手前确认四项，缺哪项问哪项：

1. **目标库与表**：主库还是埋点库（`mugsun-boot-track`，目录与 `T` 版本号独立）。
2. **改动类型**：新建表、加列、改列、加索引、补数据（已发布迁移只增不改）。
3. **租户与唯一口径**：是否需 `tenant_id`；唯一键是租户内还是全局、是否仅约束未删除行。
4. **发布阶段**：看 `db/RELEASED-*.sha256`，决定并入基线还是递增增量号。

## 默认值与自动化守卫

- **边界**：只管数据库层（表/列/索引/约束/迁移）；实体与业务分层归 `mugsun-design`，提交登记归 `mugsun-commit`。
- **CI 自动化守卫（代码即记忆，不只靠散文）**：
  - `SqlReservedWordGuardTest` 自动拦截跨 6 方言保留字违规；
  - `SingleBaselineMigrationGuardTest` 自动锁死基线迁移纪律；
  - 配套守卫：`V21ColumnCapacityGuardTest`、`UniqueIndexDeleteFlagMigrationTest`、`OpenGaussMigrationBanTest`、`HighVolumeIndexGuardTest` 与 `scripts/check-released-migrations.sh`（已发布迁移逐字节校验，清单 `db/RELEASED-*.sha256` 只追加不改）。
- **公共列与租户列**：按 `BaseEntity` 写全 `id`（雪花 `BIGINT`）、`create_time`/`update_time`（`TIMESTAMP` 默认 `now()`）、`is_deleted`（`INT NOT NULL DEFAULT 0`，0 正常 / 1 删除）；`tenant_id` 参照同域邻表类型（主库多 `VARCHAR(12)`、`flow_*` 为 `VARCHAR(40)`，不一致先问）。
- **目录与版本号**：
  - 主库六套（`mugsun-boot-core/src/main/resources/db/`）：PG/金仓 `migration/`、MySQL 8 `migration-mysql/`、达梦 DM8 `migration-dm/`、openGauss 6 `migration-og/`、Oracle `migration-oracle/`、SQL Server `migration-sqlserver/`；六套同号同义、只增不补、跳号正常（Java 迁移亦占号）；发布前并基线走 `python3 scripts/squash_flyway_baseline.py <主次版本号>`，保留 `-- 原 <文件名>` 段头。
  - 埋点库（仅 PG）：`mugsun-boot-track/src/main/resources/db/track/migration/`，`T` 开头独立编号。
- **唯一键与索引命名**：
  - 默认租户内且仅约束未删行：PG/金仓/SQL Server 用 `WHERE is_deleted = 0` 部分唯一索引；MySQL 8/达梦/Oracle 用 `CASE WHEN is_deleted = 0 THEN 列 END` 表达式唯一索引（MySQL 8 加双层括号），禁 `(列, is_deleted)`；openGauss 按目标版本核对。例外明说（如 `uk_tenant_code` 全量唯一）。
  - 命名：`idx_<短名>`、`uk_<短名>`，不回改旧索引名。
- **引擎特殊限制**：
  - 非 PG 引擎不建 PostGIS 表（如 `gis_feature`），缺能力段写占位（DM `SELECT 1 FROM DUAL`，OG `SELECT 1`）；带 `-- pg2<dialect>: manual` 的文件须手工同步；openGauss 禁 `ADD COLUMN IF NOT EXISTS` 且不走 Flyway（用 `gsql -1 -v ON_ERROR_STOP=1` 执行 `DBCOMPATIBILITY 'PG'` 库）；达梦禁 `disql` 跑迁移且 JDBC 禁加 `compatibleMode=oracle`。
  - 删改迁移文件后须先 `mvn clean` 防 `target/` 残留撞号。

### 六方言多库铁律（零容忍，由 `SqlReservedWordGuardTest` 等 CI 兜底）

1. **保留字禁表**：自有表名/列名严禁命中 6 方言保留字（DM8 `context`；Oracle/DM8 `size`/`level`/`access`/`uid`/`mode`/`resource`/`comment`/`session`；MySQL 8 `release`/`order`/`group`/`key`/`value`/`rank`/`system`/`describe`/`condition`；通用 `user`/`domain`）。**首选改安全业务列名，禁靠引号硬扛**；仅第三方不可变表（如 Seata `undo_log."context"`）允许方言引号转义并文档化 DM8 `EXCLUDE_RESERVED_WORDS=CONTEXT`。
2. **Oracle `'' IS NULL`**：严禁 `VARCHAR2(...) DEFAULT '' NOT NULL`（插 `""` 必炸 `ORA-01400`/`ORA-01407`）；允许空串的可选文本列在 Oracle 保持可空，Java 映射侧 `null -> ""` 归一化。
3. **口令/密文列宽 `>= 255`**：Argon2id（105+ 字符）及 SM4-GCM/AEAD 密文列一律 `>= VARCHAR(255)`（较长密文/TOTP/盲索引按实际给 512），留足 2× 余量，禁拍脑袋给 64/100/128。
4. **六方言 `ALTER TABLE` 速查**：

| 方言 | 扩宽原 `NOT NULL` 列至 255 | 幂等加列 | 易踩陷阱 |
| --- | --- | --- | --- |
| **PG / 金仓** | `ALTER TABLE t ALTER COLUMN col TYPE VARCHAR(255);` | `ADD COLUMN IF NOT EXISTS col VARCHAR(64);` | `TYPE` 保留原 `NOT NULL` |
| **openGauss 6** | `ALTER TABLE t ALTER COLUMN col TYPE VARCHAR(255);` | `DO $$ BEGIN IF NOT EXISTS (...information_schema.columns...) THEN ALTER TABLE t ADD COLUMN col VARCHAR(64); END IF; END $$;` | **禁** `ADD COLUMN IF NOT EXISTS` |
| **MySQL 8** | `ALTER TABLE t MODIFY COLUMN col VARCHAR(255) NOT NULL;` | `ADD COLUMN col VARCHAR(64);`（靠版本号） | **漏写 `NOT NULL`/`DEFAULT` 会静默丢失** |
| **达梦 DM8** | `ALTER TABLE t MODIFY col VARCHAR(255);` | `ADD COLUMN col VARCHAR(64);` | 无 `COLUMN`；DDL 不回滚，校验放首部 |
| **Oracle** | `ALTER TABLE t MODIFY col VARCHAR2(255);` | `ADD col VARCHAR2(64);`（用 `VARCHAR2`/`NUMBER`） | **禁重复 `NOT NULL`**（`ORA-01442`）；禁 `DEFAULT '' NOT NULL` |
| **SQL Server** | `ALTER TABLE t ALTER COLUMN col NVARCHAR(255) NOT NULL; GO` | `IF COL_LENGTH(N'dbo.t', N'col') IS NULL ALTER TABLE t ADD col NVARCHAR(64); GO` | **必留 `NOT NULL`**；建表用 `OBJECT_ID`；批间写 `GO` |

## 不适用于

设计实体/服务/前端（走 `mugsun-design`）；`mugsun-core` starter；修改已发布迁移或回填跳号；未经确认的一次性生产补数进基线。

## 步骤

1. **核现状**：读各 `db/migration*/README.md`、目标表基线段与 `db/RELEASED-*.sha256`，确认最大版本号、现有列/索引与是否已发布。
2. **写 PG 源脚本**：满足上述三条铁律（保留字、Oracle 空串、列宽 `>= 255`），补齐表/列 `COMMENT` 且尽量幂等；埋点库只写 `Tn__<说明>.sql` 后跳至第 5 步。
3. **转其余五方言**：在 `mugsun-boot` 根执行 `python3 scripts/pg_to_{mysql,dm,oracle,sqlserver}.py` 与 `python3 scripts/pg_to_opengauss.py <源> <目标>`，手工同步带 `manual` 标记的文件，并对照速查表逐条核对语法差异。
4. **跑守卫校验**：跑 `SqlReservedWordGuardTest`、`SingleBaselineMigrationGuardTest`、`scripts/check-released-migrations.sh`（CI 需 `BASE_SHA`）。
5. **真引擎实测**：删改过脚本先 `mvn clean`；空库冷启动跑通 PG + MySQL 8.4（含完整播种验证无溢出/保留字错），按风险在目标国产库环境验 openGauss/DM8/金仓。
6. **交棒**：把迁移文件名、唯一键与索引清单交 `mugsun-design`；审核走 `mugsun-audit`，发版哈希登记走 `mugsun-commit`。

## 产出

- 主库六套同号迁移文件（或埋点库单份 `Tn` 文件）。
- 核对清单：变更表列、`tenant_id` 邻表依据、唯一键与索引名、六方言占位/差异、版本号依据、守卫测试与真引擎实测结果。
- 发版待办：需追加至 `db/RELEASED-*.sha256` 的行（或注明暂不登记）。
