# 方言速查 · 主库

先核对目标引擎和相邻脚本。PG / 金仓共用 `migration/`，其他目录后缀为 mysql、dm、og、oracle、sqlserver。
把下表的 t、c 换成实际表列名。扩宽示例假定原列非空且无默认值。重复执行前要核对已有对象的定义。

| 引擎 | 扩宽原非空列 | 给 t 增加可空列 | 重放条件 |
| --- | --- | --- | --- |
| PG / 金仓 | `ALTER TABLE t ALTER COLUMN c TYPE VARCHAR(255);` | `ALTER TABLE t ADD COLUMN IF NOT EXISTS c VARCHAR(64);` | 加列有保护 |
| MySQL 8 | `ALTER TABLE t MODIFY COLUMN c VARCHAR(255) NOT NULL;` | `ALTER TABLE t ADD COLUMN c VARCHAR(64);` | 单次。MODIFY 重述原默认值、注释等属性 |
| DM8 | `ALTER TABLE t MODIFY c VARCHAR(255);` | `ALTER TABLE t ADD c VARCHAR(64);` | 单次。先校验再做 DDL，不能依赖回滚 |
| openGauss 5.1-lite | `ALTER TABLE t ALTER COLUMN c TYPE VARCHAR(255);` | 见下方 DO 块 | 加列有保护，禁用 PG 的 IF NOT EXISTS 加列语法 |
| Oracle 23 | `ALTER TABLE t MODIFY c VARCHAR2(255);` | `ALTER TABLE t ADD c VARCHAR2(64);` | 单次。MODIFY 勿重复 NOT NULL |
| SQL Server 2022 | `ALTER TABLE t ALTER COLUMN c NVARCHAR(255) NOT NULL;` | 见下方 COL_LENGTH | 加列有保护，批间 GO 单独一行 |

openGauss-lite 5.1 使用 `DBCOMPATIBILITY 'PG'`、`gsql -1 -v ON_ERROR_STOP=1`，不走 Flyway。按实际 schema 核对小写对象名。

```sql
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 't' AND column_name = 'c') THEN
    ALTER TABLE t ADD COLUMN c VARCHAR(64);
  END IF;
END $$;
```

SQL Server 建表用 `IF OBJECT_ID(N'dbo.t', N'U') IS NULL`，对象名与实际 schema 一致。索引需另查 sys.indexes 或按版本单次执行。

```sql
IF COL_LENGTH(N'dbo.t', N'c') IS NULL
    ALTER TABLE dbo.t ADD c NVARCHAR(64);
GO
```

## 租户内仅活跃行唯一

以下每段独立使用。示例按版本单次执行，业务键和租户列非空。若需空值过滤，对每个表达式使用相同的完整条件。

```sql
-- PG / 金仓
CREATE UNIQUE INDEX IF NOT EXISTS uk_webhook_tenant_code ON sys_webhook_endpoint (tenant_id, endpoint_code) WHERE is_deleted = 0;

-- MySQL 8，每个表达式单独括起，外层再加括号
CREATE UNIQUE INDEX uk_webhook_tenant_code ON sys_webhook_endpoint
  ((CASE WHEN is_deleted = 0 THEN tenant_id END), (CASE WHEN is_deleted = 0 THEN endpoint_code END));

-- Oracle
CREATE UNIQUE INDEX uk_webhook_tenant_code ON sys_webhook_endpoint (
    CASE WHEN is_deleted = 0 THEN tenant_id END, CASE WHEN is_deleted = 0 THEN endpoint_code END);

-- DM8
CREATE UNIQUE INDEX uk_webhook_tenant_code ON sys_webhook_endpoint (
    CASE WHEN is_deleted = 0 THEN tenant_id END, CASE WHEN is_deleted = 0 THEN endpoint_code END);

-- openGauss
CREATE UNIQUE INDEX uk_webhook_tenant_code ON sys_webhook_endpoint (
    (CASE WHEN is_deleted = 0 THEN tenant_id END), (CASE WHEN is_deleted = 0 THEN endpoint_code END));

-- SQL Server
CREATE UNIQUE INDEX uk_webhook_tenant_code ON sys_webhook_endpoint (tenant_id, endpoint_code) WHERE is_deleted = 0;
GO
```

**必须复核**。上游 `scripts/pg_to_dm.py` 的 `drop_if_not_exists` 和 `scripts/pg_to_opengauss.py` 的 `index_repl` 会剥离 WHERE，遇 IS NOT NULL 还可能把 UNIQUE 降为普通索引。
在未发布的目标草稿中，用上述对应整条 CREATE UNIQUE INDEX 替换错误索引，逐列套 CASE，省略 ELSE 使已删行各键均为 NULL。DM 文件首行加 `-- pg2dm: manual`。OG 转换器直接写目标，不识别该标记。
对照 `migration-dm/V1__baseline.sql`、`migration-og/V1__baseline.sql` 的 `unique-index-delete-flag` 段。若已发布，只能另写新迁移并先查重。

## 列与元数据

- Oracle 的 `'' IS NULL`。可选文本保持可空，禁两种顺序的空串默认值加 NOT NULL。扩宽非空列时重复声明 NOT NULL 可触发 ORA-01442。
- 口令哈希、密文至少 255，按编码后最大长度和余量决定是否用 512 或更宽。SQL Server 用 NVARCHAR，Oracle 用 VARCHAR2。
- MySQL 和 SQL Server 转换器删除 COMMENT ON。逐项核数，按需补 MySQL 表列 COMMENT 或 SQL Server 扩展属性。核对排序规则对业务键大小写的影响。
- DM8 的 ADD 无 COLUMN，迁移禁用 disql，JDBC 不加 compatibleMode=oracle。非 PG 引擎不照搬 PostGIS。缺能力时用有说明的可执行占位，如 DM 的 SELECT 1 FROM DUAL。
