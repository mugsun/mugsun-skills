---
name: mugsun-db
description: Writes Mugsun Flyway migrations when changing six-dialect V-series or server T-series DDL. 维护主库六方言和服务端埋点库双方言的表、列与索引。不用于浏览器采集或业务模块设计。
license: MIT
compatibility: Python 3 and Git for convert-new.py. Migration checks also use Bash, Maven and the project JDK.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# mugsun-db · 多方言迁移

1. 从上下文确认目标库与表、改动类型、租户及唯一范围、发布状态。只追问仍不明确的事项。
2. 先读 `db/RELEASED-*.sha256`、Git HEAD、暂存区、工作树 SQL 与 Java，再对照 README。冲突时以清单和代码为准。
3. 已发布文件逐字节不动，发版时才追加清单。保留基线文件名和 `-- section:` 段头，不补历史空号。
4. 各组独立取最大占用版本加一。先列出本次各目录预期文件集合，保留 V1/T1，增量同组同号同名。

| 组 | SQL 目录与编号 | Java 占号（相对模块目录） |
| --- | --- | --- |
| 主库 | `mugsun-boot-core/src/main/resources/db/migration{,-mysql,-dm,-og,-oracle,-sqlserver}/Vn__desc.sql` | `src/main/java/db/migration/` 的 V17 |
| 埋点 | `mugsun-boot-track/src/main/resources/db/track/migration{,-mysql}/Tn__desc.sql` | `src/main/java/db/track/migration/` 的 T4 |

- 编写 PG 源文件前先看邻表。主库常用 `id BIGINT PRIMARY KEY`、`create_time` / `update_time TIMESTAMP`、`is_deleted INT NOT NULL DEFAULT 0`。核实时间默认值及租户列宽、空值和默认值，勿一律套用 `VARCHAR(12)`。
- 表列名避开保留字，引号不能豁免。口令和密文至少 255，按实际长度扩容。Oracle 可选文本允许 NULL。补齐表列 COMMENT。
- 默认按租户约束未删除行，禁用 `(业务键, is_deleted)` 代替。全量唯一需明确业务理由。沿用 `uk_`、`idx_`。
- 写 DDL 前读[方言矩阵和唯一键模板](references/dialects.md)。优先幂等，明确哪些语句只执行一次。

## 同步方言

**T 系列**直接手工同步同名 MySQL 文件，跳过转换器。按[守卫与埋点库](references/guards-and-track.md)核对 PG 运行、MySQL 结构。

**V 系列**逐个处理新增未发布文件。以下在仓库根执行。其他安装方式从本文件所在目录定位 `<skill-dir>/scripts/convert-new.py`，替换变量路径即可。
```bash
tool=.agents/skills/mugsun-db/scripts/convert-new.py
sql=V22__webhook_endpoint.sql  # 换成本次文件名
python3 "$tool" --dry-run "$sql"
python3 "$tool" --strict "$sql"
```
- 严格模式通过即新建五份文件。若仅因唯一键转换告警中止，可用 `python3 "$tool" "$sql"` 生成待修草稿。硬错误必须先修 PG 源或转换逻辑。
- **逐个检查 DM8 和 openGauss**。若 WHERE 丢失，按模板对每个键列加 CASE，保留 UNIQUE。只修本次未发布文件。核对所有方言的注释、类型、默认值和索引。
- 已有目标用 `python3 "$tool" --diff "$sql"` 比较现有文件与重新生成的草稿。保留人工修正，勿盲目套用差异。禁止在原工作树直接批跑上游转换器。

## 验收与交付

1. 实测同租户活跃重复被拒、跨租户可共用、软删除后可复用两轮。六方言逐项确认，不能只看转换退出码。
2. 依[守卫清单](references/guards-and-track.md)检查文件集合、列宽、保留字及相关 Java 测试。删改迁移后先 `mvn clean`。本地运行

```bash
BASE_SHA=$(git rev-parse HEAD) scripts/check-released-migrations.sh
python3 -m unittest scripts/ci/test_migration_guard.py scripts/ci/test_mysql_migration_guard.py scripts/ci/test_og_migration_ban.py -v
```

3. 主库用 PG 与 MySQL 8.4 空库验证迁移与播种，按风险扩展其他引擎。说明未运行项，模拟测试不能替代真库。
4. 交付迁移清单、版本依据、租户与索引口径、手工差异、测试结果及发版登记待办。独立安装可直接交付。若已安装，可选交给 `mugsun-boot` 处理实体、`mugsun-audit` 审核、`mugsun-commit` 登记发布。
