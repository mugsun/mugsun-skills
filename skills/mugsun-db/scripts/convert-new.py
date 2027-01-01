#!/usr/bin/env python3
"""在 mugsun-boot 仓库内为一份新增、未发布的 PG 迁移生成五份方言脚本。"""

import argparse
import difflib
import os
import re
import shutil
import subprocess
import sys
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory


DB = Path("mugsun-boot-core/src/main/resources/db")
JAVA = Path("mugsun-boot-core/src/main/java/db/migration")
DIALECTS = {"mysql": "MySQL", "dm": "DM8", "oracle": "Oracle",
            "sqlserver": "SQL Server", "opengauss": "openGauss (OG)"}
BATCH = tuple(dialect for dialect in DIALECTS if dialect != "opengauss")
ENTRY = re.compile(r"[0-9a-f]{64}\s+(?:\S+/)?([VT])([0-9]+(?:_[0-9]+)*)__[A-Za-z0-9_]+\.sql")
MIGRATION = re.compile(r"V([0-9]+(?:[._][0-9]+)*)__.*\.(?:sql|java)", re.DOTALL)
NEW_SQL = re.compile(r"V([1-9][0-9]*(?:_[0-9]+)*)__[A-Za-z0-9_]+\.sql")


def parse_version(raw):
    parts = [int(part) for part in raw.replace(".", "_").split("_")]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()
    return tuple(parts)


def repo_root():
    cwd = Path.cwd()
    for root in (cwd, *cwd.parents):
        if (root / ".git").exists():
            return root
    sys.exit("找不到 Git 仓库根目录，请在 mugsun-boot 仓库内运行")


def source_name(root, arg):
    path = Path(arg)
    name = path.name
    if re.fullmatch(r"T[0-9]+(?:_[0-9]+)*__.+\.sql", name):
        sys.exit("埋点库 T 系列请手工同步到 db/track/migration-mysql/，不使用主库转换器")
    if not NEW_SQL.fullmatch(name):
        sys.exit("只接受单个主库迁移文件名 Vn__description.sql")
    expected = DB / "migration" / name
    if path.parent != Path(".") and path != expected and Path(os.path.abspath(path)) != root / expected:
        sys.exit(f"请提供 PG 源文件名或路径 {expected}")
    return name


def check_unreleased(version, root):
    manifests = sorted((root / "db").glob("RELEASED-*.sha256"))
    if not manifests:
        sys.exit("缺少发布清单，停止转换")
    for manifest in manifests:
        entries = 0
        for line in manifest.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            entry = ENTRY.fullmatch(line.strip())
            if not entry:
                sys.exit(f"无法解析发布清单 {manifest}")
            if entry[1] == "V" and parse_version(entry[2]) >= version:
                sys.exit(f"版本未超过 {manifest} 中的 V{entry[2]}")
            entries += 1
        if not entries:
            sys.exit(f"发布清单为空 {manifest}")


def check_worktree(directories, root):
    # 索引中仍待提交的路径也要检查，即使工作区已删除或改名。
    staged = subprocess.check_output(
        ["git", "ls-files", "--cached", "-z", "--", *((p.relative_to(root) if p.is_absolute() else p) for p in directories)],
        cwd=root, text=True
    )
    base = Path(".") if root == Path.cwd() else root
    paths = {base / name for name in staged.split("\0") if name}
    for directory in directories:
        if directory.is_symlink() or directory.resolve() != directory.absolute():
            sys.exit(f"拒绝通过符号链接检查迁移 {directory}")
        paths.update(p for p in directory.rglob("V*") if p.is_file())

    # 仅允许六个 SQL 方言目录各持有一份同名迁移，Java 迁移共用版本号。
    seen = {}
    for path in sorted(paths):
        match = MIGRATION.fullmatch(path.name)
        if not match:
            continue
        key = parse_version(match[1])
        previous = seen.setdefault(key, path)
        if previous != path and not (
            path.suffix == ".sql" and previous.name == path.name
            and previous.parent in directories and path.parent in directories
            and base / JAVA not in (previous.parent, path.parent)
        ):
            sys.exit(f"迁移版本重复：{previous} 与 {path}")


def check_new(version, source, targets, root, *, preview):
    # 相对 HEAD 判断新增，兼容已暂存的文件，也拦截改名复用旧版本号。
    java_dir = (Path(".") if root == Path.cwd() else root) / JAVA
    directories = [source.parent, java_dir, *(p.parent for p in targets)]
    tracked = subprocess.check_output(
        ["git", "ls-tree", "-r", "-z", "--name-only", "HEAD", "--", *((p.relative_to(root) if p.is_absolute() else p) for p in directories)],
        cwd=root, text=True
    )
    for path in tracked.split("\0"):
        match = MIGRATION.fullmatch(Path(path).name)
        if match and parse_version(match[1]) >= version:
            sys.exit(f"版本未超过 HEAD 中的 {path}")
    check_unreleased(version, root)

    for path in (source, *targets):
        if not path.parent.is_dir():
            sys.exit(f"缺少迁移目录 {path.parent}")
        if path.parent.resolve() != path.parent.absolute() or path.is_symlink():
            sys.exit(f"拒绝通过符号链接读写迁移 {path}")
        if path != source and path.exists() and not (preview and path.is_file()):
            sys.exit(f"目标已存在，请手工核对 {path}")
    check_worktree(directories, root)


# 与 SqlReservedWordGuardTest 同步。独立安装及最小测试仓库无需 Java 源码。
ALLOWLIST = frozenset("""
flow_user.type undo_log.context
""".split())
RESERVED_WORDS = frozenset("""
size level access release domain type context user order group key value rank system
describe condition uid mode resource comment session select table where from index check
default primary foreign grant option trigger schema window groups rows row virtual
generated lateral recursive lead lag match change separator spatial stored grouping cube
empty member usage sensitive precision interval range explain show sql limit offset read
write desc asc distinct union intersect except having into values update delete insert
create drop alter rename truncate lock unlock audit file initial long maxextents minus
number offline online pctfree prior raw rowid rownum share start successful synonym
sysdate validate varchar varchar2 whenever date time timestamp binary blob clob text int
integer bigint smallint boolean float double decimal numeric char nchar nvarchar
""".split())
SQL_DATA_TYPES = frozenset("""
varchar varchar2 nvarchar char nchar bpchar int int2 int4 int8 integer bigint smallint
tinyint mediumint number numeric decimal float float8 double binary_double boolean bool
bit text longtext mediumtext tinytext clob blob bytea varbinary binary timestamp
timestamptz datetime datetime2 date time json jsonb uuid serial bigserial
""".split())
TABLE_CONSTRAINT_STARTERS = frozenset("""
constraint primary foreign unique check
""".split())
INLINE_INDEX_STARTERS = frozenset("""
index key fulltext spatial
""".split())


# 屏蔽注释和字符串内部的伪 DDL，保留 Oracle 空串。简单引号标识符还原后照常检查。
LEXEME = re.compile(
    r"""'(?:''|[^'])*'|"(?:""|[^"])*"|\x60[^\x60]*\x60|\[[^\]]*\]"""
    r"|--[^\n]*|/\*.*?(?:\*/|\Z)|^[ \t]*#[^\n]*", re.S | re.M
)
TABLE = r"(?:\w+\s*\.\s*)?(\w+)"
OPTIONAL_IF = r"(?:if\s+not\s+exists\s+)?"
CREATE = re.compile(r"\bcreate\s+(?:temporary\s+)?table\s+" + OPTIONAL_IF + TABLE + r"\s*\(")
ALTER = re.compile(r"\balter\s+table\s+(?:if\s+exists\s+)?" + TABLE + r"\s+")
ADD = re.compile(r"add\b\s*(column\b\s*)?" + OPTIONAL_IF)
UNIQUE = re.compile(
    r"\bcreate\s+unique\s+index\s+(?:concurrently\s+)?" + OPTIONAL_IF
    + r"(\w+)\s+on\s+" + TABLE + r"(?:\s+using\s+\w+)?\s*\("
)
COMMENTS = re.compile(r"\bcomment\s+on\s+(?:table|column|index)\b")
EMPTY_DEFAULT = r"\bdefault\s*(?:\(\s*''\s*\)|'')"
ORACLE_EMPTY = re.compile(
    EMPTY_DEFAULT + r"\s*(?:constraint\s+\w+\s+)?not\s+null\b"
    + r"|\bnot\s+null\s+" + EMPTY_DEFAULT
)
ORACLE_MODIFY = re.compile(r"\balter\s+table\s+" + TABLE + r"\s+modify\b[^;]*\bnot\s+null\b")


def sql_code(text):
    def mask(match):
        token = match[0]
        if token.startswith("'"):
            # 保留常量差异与大小写，避免字符串里的标点、关键字干扰 DDL 拆分。
            return "'" + token[1:-1].encode().hex() + "'"
        if token[0] in '"\x60[':
            name = token[1:-1]
            return name if re.fullmatch(r"\w+", name) else "_quoted_" + name.encode().hex()
        return " "

    return LEXEME.sub(mask, text).lower()


def fields(body):
    """从左括号之后拆分顶层字段，跳过类型参数和表达式内部逗号。"""
    items, start, depth = [], 0, 0
    for match in re.finditer(r"[,();]", body):
        char = match[0]
        if char == "(":
            depth += 1
        elif char == ")" and depth:
            depth -= 1
        elif not depth:
            items.append(body[start:match.start()].strip())
            if char != ",":
                return items, body[match.end():]
            start = match.end()
    items.append(body[start:].strip())
    return items, ""


def reserved_names(code):
    def columns(table, items, explicit=False):
        if table in RESERVED_WORDS:
            yield table
        for item in items:
            match = re.match(r"(\w+)\s+(.*)", item, re.S)
            if not match:
                continue
            col, rest = match.groups()
            # PRIMARY KEY / CHECK (...) 是约束，但 "primary" INT 仍是违规列。
            kind = re.match(r"\w+", rest)
            if not explicit and not (kind and kind[0] in SQL_DATA_TYPES):
                if col in TABLE_CONSTRAINT_STARTERS or (col in INLINE_INDEX_STARTERS and "(" in rest):
                    continue
            name = f"{table}.{col}"
            if col in RESERVED_WORDS and name not in ALLOWLIST:
                yield name

    for match in CREATE.finditer(code):
        items, _ = fields(code[match.end():])
        yield from columns(match[1], items)
    for match in ALTER.finditer(code):
        actions, _ = fields(code[match.end():])
        adding = False
        for action in actions:
            add = ADD.match(action)
            if add:
                adding = True
                body = action[add.end():].lstrip()
                items = fields(body[1:])[0] if body.startswith("(") else [body]
                yield from columns(match[1], items, bool(add[1]))
            elif adding and not re.match(r"(?:alter|drop|modify|rename|change)\b", action):
                # SQL Server 允许 ADD a INT, b INT 共用一个 ADD。
                yield from columns(match[1], [action])
            else:
                adding = False


def unwrap(tokens):
    while len(tokens) == 1 and isinstance(tokens[0], tuple):
        tokens = tokens[0]
    return tokens


def index_expression(sql):
    """将括号分组为嵌套元组，保留函数调用、运算符和字面值的边界。"""
    stack = [[]]
    for token in re.findall(r"'[0-9a-f]*'|\w+|<=|>=|<>|!=|::|\|\||\S", sql):
        if token == "(":
            stack.append([])
        elif token == ")":
            if len(stack) == 1:
                return ()
            group = tuple(stack.pop())
            stack[-1].append(group)
        else:
            stack[-1].append(token)
    return unwrap(tuple(stack[0])) if len(stack) == 1 else ()


def predicate(tokens):
    """仅去除整个谓词或完整操作数的冗余括号，保留 AND / OR 的分组。"""
    tokens = unwrap(tokens)
    for op in ("or", "and", "=", "!=", "<>", "<", ">", "<=", ">="):
        if op not in tokens:
            continue
        parts = []
        start = 0
        for i, token in enumerate(tokens):
            if token == op:
                parts.append(predicate(tokens[start:i]))
                start = i + 1
        parts.append(predicate(tokens[start:]))
        return (op, tuple(parts)) if all(parts) else ()
    return tokens


def unique_indexes(code):
    for match in UNIQUE.finditer(code):
        keys, tail = fields(code[match.end():])
        where = re.search(r"\bwhere\b(.*)", tail.partition(";")[0], re.S)
        condition = predicate(index_expression(where[1])) if where else None
        yield match.groups(), ([index_expression(key) for key in keys], condition)


def preserves_filter(index, original):
    columns, expected = original
    if not index or not expected or not all(columns):
        return False
    keys, condition = index
    if condition is not None:
        return keys == columns and condition == expected
    if len(keys) != len(columns):
        return False
    for key, col in zip(keys, columns):
        if key[:2] != ("case", "when") or key[-1] != "end" or "then" not in key:
            return False
        then = key.index("then")
        end = -3 if key[-3:] == ("else", "null", "end") else -1
        if predicate(key[2:then]) != expected or unwrap(key[then + 1:end]) != col:
            return False
    return True


def validate_sql(label, data):
    code = sql_code(data.decode("utf-8-sig"))
    if not re.sub(r"(?m)^\s*go\s*$", "", code).strip(" \t\r\n;/"):
        sys.exit(f"{label} 方言产物为空或无可执行 SQL，停止回写")
    bad = sorted(set(reserved_names(code)))
    if bad:
        sys.exit(f"{label} 表名或列名命中保留字：{', '.join(bad)}")
    if label == "Oracle":
        if ORACLE_EMPTY.search(code):
            sys.exit("Oracle 禁止 DEFAULT '' NOT NULL 或 NOT NULL DEFAULT ''，可选文本应允许 NULL")
        if ORACLE_MODIFY.search(code):
            sys.exit("Oracle 禁止 MODIFY 重复声明 NOT NULL")
    return code


def audit(name, pg, outputs, *, diff):
    warnings = []
    # 旧版允许多段号，优先走 HEAD、发布清单和重复版本检查。
    if not re.fullmatch(r"V[0-9]+__[a-z0-9_]+\.sql", name) or int(name[1:].split("__")[0]) > 2147483647:
        warnings.append(f"{name} 不符合 SingleBaselineMigrationGuardTest 的单段整数版本和小写文件名规则")
    required = [(key, index) for key, index in unique_indexes(pg) if index[1] is not None]
    expected = len(COMMENTS.findall(pg))
    if diff:
        print("仅比较现有目标与重新生成的草稿，以下告警针对草稿。", file=sys.stderr)
    for dialect, (path, data) in zip(DIALECTS, outputs):
        label = DIALECTS[dialect]
        code = validate_sql(label, data)
        actual = len(COMMENTS.findall(code))
        note = f"（移除 {expected - actual} 条，需核对元数据）" if actual < expected else ""
        print(f"[{label}] {path.parent.name}/{name}  COMMENT ON {actual}/{expected}{note}",
              file=sys.stderr if diff else sys.stdout)
        indexes = {}
        for key, index in unique_indexes(code):
            indexes[key] = index if key not in indexes else None
        for key, original in required:
            if not preserves_filter(indexes.get(key), original):
                clause = "WHERE is_deleted = 0" if original[1] == predicate(index_expression("is_deleted = 0")) else "PG WHERE"
                warnings.append(
                    f"{label} {key[1]}.{key[0]} 缺少等价的 {clause} 唯一约束，"
                    "请保留完整谓词或对每个键使用 CASE WHEN 完整谓词 THEN 列 END，"
                    "见 references/dialects.md"
                )
    for warning in warnings:
        print("[ACTION REQUIRED]", warning, file=sys.stderr)
    return warnings


def generate(root, source, targets, original):
    # 只复制新增 PG 源和转换器，保证依赖 __file__ 的批量转换器也隔离运行。
    with TemporaryDirectory(prefix="mugsun-db-") as tmp:
        work = Path(tmp).resolve()
        src = (source.relative_to(root) if source.is_absolute() else source)
        (work / src.parent).mkdir(parents=True)
        (work / src).write_bytes(original)
        (work / "scripts").mkdir()
        for dialect in DIALECTS:
            script = Path("scripts") / f"pg_to_{dialect}.py"
            shutil.copyfile(root / script, work / script)
            args = [src, (targets[-1].relative_to(root) if targets[-1].is_absolute() else targets[-1])] if dialect == "opengauss" else []
            subprocess.run([sys.executable, script, *args], cwd=work,
                           stdout=subprocess.DEVNULL, check=True)
        outputs = []
        for path in targets:
            result = work / (path.relative_to(root) if path.is_absolute() else path)
            if result.is_symlink() or result.parent.resolve() != result.parent:
                sys.exit(f"拒绝通过符号链接读取方言产物 {path.name}")
            if not result.is_file():
                sys.exit(f"方言产物为空或缺失 {path.parent.name}/{path.name}")
            outputs.append((path, result.read_bytes()))
        return outputs


def show_diff(root, outputs):
    for path, data in outputs:
        rel = (path.relative_to(root) if path.is_absolute() else path)
        old = path.read_bytes() if path.exists() else b""
        if old == data:
            continue
        for line in difflib.unified_diff(
            old.decode().splitlines(keepends=True), data.decode().splitlines(keepends=True),
            fromfile=f"working/{rel}" if path.exists() else "/dev/null", tofile=f"generated/{rel}"
        ):
            sys.stdout.write(line if line.endswith("\n") else line + "\n\\ No newline at end of file\n")


def convert(name, *, dry_run=False, diff=False, strict=False):
    root = repo_root()
    name = source_name(root, name)
    version = parse_version(NEW_SQL.fullmatch(name)[1])
    base = Path(".") if root == Path.cwd() else root
    source = base / DB / "migration" / name
    targets = [base / DB / f"migration-{dialect}" / name for dialect in (*BATCH, "og")]
    preview = dry_run or diff
    check_new(version, source, targets, root, preview=preview)
    if not source.is_file():
        sys.exit(f"PG 源文件缺失或为空 {source}")
    original = source.read_bytes()
    if not original.strip():
        sys.exit(f"PG 源文件缺失或为空 {source}")

    pg = validate_sql("PG", original)
    outputs = generate(root, source, targets, original)
    warnings = audit(name, pg, outputs, diff=diff)
    check_new(version, source, targets, root, preview=preview)
    if source.read_bytes() != original:
        sys.exit("方言产物为空或 PG 源已变更，停止回写")
    if diff:
        show_diff(root, outputs)
    if strict and warnings:
        sys.exit("--strict 检测到需人工修复的问题，未写入目标文件")
    if preview:
        print("只读预览完成，未写入目标文件", file=sys.stderr if diff else sys.stdout)
        return

    with ExitStack() as rollback:
        for path, data in outputs:
            with path.open("xb") as output:
                # 独占创建成功后立即登记，写入或关闭失败也回滚当前文件。
                rollback.callback(path.unlink, missing_ok=True)
                if output.write(data) != len(data):
                    raise OSError(f"方言产物写入不完整 {path}")
        rollback.pop_all()
    print("已新建 5 份方言草稿，须人工修复" if warnings else "已新建 5 份方言迁移，请复核")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", metavar="Vn__description.sql", help="新增 PG 文件名或源路径，T 系列手工同步")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--dry-run", action="store_true", help="只读转换与检查，不写入目标")
    modes.add_argument("--diff", action="store_true", help="只读比较现有目标与重新生成的草稿")
    parser.add_argument("--strict", action="store_true", help="遇需人工修复的告警即失败，不写入目标")
    try:
        convert(**vars(parser.parse_args()))
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
    except (OSError, UnicodeError) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
