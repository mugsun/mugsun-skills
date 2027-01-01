#!/usr/bin/env python3
"""独立检查 SQL，或在 mugsun-boot 中为新增、未发布的 PG 迁移生成五份方言脚本。"""

import argparse
import difflib
import json
import os
import re
import shutil
import subprocess
import sys
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import NamedTuple, Optional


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
real money smallmoney nvarchar2 nclob raw double precision binary_float xml
datetimeoffset smalldatetime image uniqueidentifier ntext smallserial
""".split())
TABLE_CONSTRAINT_STARTERS = frozenset("""
constraint primary foreign unique check
""".split())
INLINE_INDEX_STARTERS = frozenset("""
index key fulltext spatial
""".split())


class Token(NamedTuple):
    kind: str
    value: str
    raw: str
    line: int
    col: int


def lex(text):
    """Skip trivia, keeping the original spelling and 1-based source coordinates."""
    i, line, col = 0, 1, 1
    n = len(text)
    line_start = True
    while i < n:
        start = i
        ch = text[i]
        pair = text[i:i + 2]
        i += 1
        kind = value = None
        if ch.isspace():
            while i < n and text[i].isspace():
                i += 1
        elif pair == "--" or (ch == "#" and line_start):
            while i < n and text[i] not in "\r\n":
                i += 1
        elif pair == "/*":
            i += 1
            depth = 1
            while depth and i < n:
                if text.startswith("/*", i):
                    depth += 1
                    i += 2
                elif text.startswith("*/", i):
                    depth -= 1
                    i += 2
                else:
                    i += 1
        elif ch in "'\"\x60[":
            close = "]" if ch == "[" else ch
            kind = "string" if ch == "'" else "identifier"
            end = n
            while i < n:
                if text[i] == close:
                    if i + 1 == n or text[i + 1] != close:
                        end = i
                        i += 1
                        break
                    i += 1
                i += 1
            value = text[start + 1:end].replace(close * 2, close)
            if kind == "identifier":
                value = value.lower()
        elif ch == "$":
            end = i
            if end < n and (text[end].isalpha() or text[end] == "_"):
                while end < n and (text[end].isalnum() or text[end] == "_"):
                    end += 1
            if end < n and text[end] == "$":
                tag = text[start:end + 1]
                stop = text.find(tag, end + 1)
                i = n if stop < 0 else stop + len(tag)
                kind = "string"
                value = text[end + 1:n if stop < 0 else stop]
            else:
                kind = "operator"
        elif ch.isalpha() or ch == "_":
            kind = "word"
            while i < n and (text[i].isalnum() or text[i] in "_$"):
                i += 1
            value = text[start:i].lower()
        elif ch.isdigit() or (ch == "." and i < n and text[i].isdigit()):
            kind = "number"
            while i < n and text[i].isdigit():
                i += 1
            if ch != "." and i < n and text[i] == ".":
                i += 1
                while i < n and text[i].isdigit():
                    i += 1
            if i < n and text[i] in "eE":
                j = i + 1
                if j < n and text[j] in "+-":
                    j += 1
                if j < n and text[j].isdigit():
                    i = j + 1
                    while i < n and text[i].isdigit():
                        i += 1
        elif ch in "(),;.":
            kind = "punctuation"
        else:
            kind = "operator"
            if pair in {"<=", ">=", "<>", "!=", "::", "||"}:
                i += 1

        raw = text[start:i]
        if kind:
            yield Token(kind, raw if value is None else value, raw, line, col)
        span = raw.replace("\r\n", "\n").replace("\r", "\n")
        if "\n" in span:
            line += span.count("\n")
            col = 1 + len(span.rpartition("\n")[2])
            line_start = ch.isspace()
        else:
            col += len(raw)
            if not ch.isspace():
                line_start = False


def keyword(item):
    return item.value if isinstance(item, Token) and item.kind == "word" else None


def name_token(item):
    return isinstance(item, Token) and item.kind in ("word", "identifier")


def statements(tokens, malformed=None):
    """Group parentheses once. Only top-level delimiters terminate a statement."""
    stack = [[]]
    for i, token in enumerate(tokens):
        batch = (keyword(token) == "go"
                 and (not i or tokens[i - 1].line < token.line)
                 and (i + 1 == len(tokens) or tokens[i + 1].line > token.line))
        if len(stack) == 1 and (token.raw == ";" or batch or token.raw == "/" and not stack[0]):
            if stack[0]:
                yield stack[0]
                stack = [[]]
        elif token.raw == "(":
            group = []
            stack[-1].append(group)
            stack.append(group)
        elif token.raw == ")":
            if len(stack) > 1:
                stack.pop()
            elif malformed:
                malformed(token)
        else:
            stack[-1].append(token)
    if len(stack) > 1 and malformed:
        malformed(tokens[-1])
    if stack[0]:
        yield stack[0]


def clauses(items):
    start = 0
    for i, item in enumerate(items):
        if isinstance(item, Token) and item.raw == ",":
            if i > start:
                yield items[start:i]
            start = i + 1
    if start < len(items):
        yield items[start:]


class Cursor:
    def __init__(self, items):
        self.items = items
        self.pos = 0

    def peek(self):
        return self.items[self.pos] if self.pos < len(self.items) else None

    def take(self, *words):
        part = self.items[self.pos:self.pos + len(words)]
        if tuple(map(keyword, part)) == words:
            self.pos += len(words)
            return True
        return False

    def name(self):
        token = self.peek()
        if not name_token(token):
            return None
        self.pos += 1
        while (self.pos + 1 < len(self.items) and isinstance(self.peek(), Token)
               and self.peek().raw == "." and name_token(self.items[self.pos + 1])):
            token = self.items[self.pos + 1]
            self.pos += 2
        return token

    def rest(self):
        return self.items[self.pos:]


def unwrap(tokens):
    while len(tokens) == 1 and isinstance(tokens[0], tuple):
        tokens = tokens[0]
    return tokens


def expression(items):
    """Preserve literal case, function arguments, operators and nested groups."""
    def convert(item):
        if isinstance(item, list):
            return tuple(map(convert, item))
        if item.kind == "string":
            return item.raw
        if item.kind == "identifier" and item.value in {
                "and", "or", "case", "when", "then", "else", "end", "null", "=", "<", ">"}:
            return item.raw
        return item.value

    return unwrap(tuple(map(convert, items)))


def outer_terms(tokens):
    """Skip the inside of a CASE expression, including nested CASEs."""
    depth = 0
    for i, token in enumerate(tokens):
        if token == "case":
            depth += 1
        elif token == "end" and depth:
            depth -= 1
        elif not depth:
            yield i, token


def predicate(tokens):
    """Remove redundant operand parentheses without flattening AND / OR groups."""
    tokens = unwrap(tokens)
    terms = list(outer_terms(tokens))
    for op in ("or", "and", "=", "!=", "<>", "<", ">", "<=", ">="):
        positions = [i for i, token in terms if token == op]
        if positions:
            parts = tuple(predicate(tokens[left + 1:right])
                          for left, right in zip([-1] + positions, positions + [len(tokens)]))
            return (op, parts) if all(parts) else ()
    return tokens


LIVE_FILTER = predicate(("is_deleted", "=", "0"))


def requires_live_row(condition):
    if condition == LIVE_FILTER:
        return True
    if condition and condition[0] in ("and", "or") and len(condition) == 2 and isinstance(condition[1], tuple):
        combine = any if condition[0] == "and" else all
        return combine(requires_live_row(part) for part in condition[1])
    return False


def case_guard(key):
    if key[:2] != ("case", "when") or key[-1] != "end":
        return None, ()
    body = key[2:-1]
    if body[-2:] == ("else", "null"):
        body = body[:-2]
    markers = [(i, term) for i, term in outer_terms(body) if term in ("when", "then", "else", "end")]
    if len(markers) != 1 or markers[0][1] != "then":
        return None, ()
    then = markers[0][0]
    return predicate(body[:then]), unwrap(body[then + 1:])


def preserves_filter(index, original):
    columns, expected = original
    if not index or not expected or not all(columns):
        return False
    keys, condition = index
    if condition is not None:
        return keys == columns and condition == expected
    return len(keys) == len(columns) and all(
        case_guard(key) == (expected, col) for key, col in zip(keys, columns)
    )


class Index(NamedTuple):
    name: str
    table: str
    unique: bool
    keys: list
    condition: Optional[tuple]


# Additional names historically checked by the single-file MCP guard.
CHECK_RESERVED = RESERVED_WORDS.union("""
and or not is in as like case when then else end null join on by constraint references
current current_date current_time current_timestamp unique view procedure function
return returning database keys rowcount column columns left right top first last operator
public password name_space all any both for if between true false with
""".split())


def empty_default(items, i):
    pos = i + 1
    if pos < len(items) and keyword(items[pos]) == "n":
        pos += 1
    if pos >= len(items):
        return False
    value = items[pos]
    while isinstance(value, list) and len(value) == 1:
        value = value[0]
    if isinstance(value, list) and len(value) == 2 and keyword(value[0]) == "n":
        value = value[1]
    if not isinstance(value, Token) or value.raw != "''":
        return False
    return pos + 1 == len(items) or keyword(items[pos + 1]) in {
        "constraint", "not", "null", "primary", "unique", "references", "check", "enable"
    }


def ast_statements(text, dialect, parts):
    """Optional AST dispatch. Keep source tokens for exact positions and literal spelling."""
    try:
        import sqlglot
        read = {"pg": "postgres", "opengauss": "postgres", "dm": "oracle",
                "sqlserver": "tsql", "auto": None}.get(dialect, dialect)
        trees = [tree for tree in sqlglot.parse(text, read=read) if tree is not None]
        # A dialect can reinterpret a batch boundary or return a generic command.
        # Never let a mismatched AST hide a statement found in the source stream.
        if len(trees) == len(parts) and all(
            tree.key != "command" and tree.key == keyword(part[0])
            for tree, part in zip(trees, parts)
        ):
            return trees
    except Exception:
        # Vendor syntax and unsupported versions must still get all local checks.
        pass
    return None


class SqlParser:
    def __init__(self, dialect, *, single=False):
        self.single = single
        self.dialect = dialect
        self.reserved = CHECK_RESERVED if single else RESERVED_WORDS
        self.oracle = dialect in {"oracle", "auto"}
        self.backend = "token-stream"
        self.violations = []
        self.bad_names = set()
        self.comments = 0
        self.indexes = []
        self.created_tables = set()
        self.soft_tables = set()
        self.unique_checks = []
        self.unguarded = []

    def report(self, token, rule, message, hint):
        self.violations.append(dict(line=token.line, column=token.col, rule=rule,
                                    severity="error", message=message, fixHint=hint))

    def malformed(self, token):
        self.report(token, "unsupported-ddl", "Malformed or unsupported DDL",
                    "Check the table, action, index name and parenthesized column list")

    def parse(self, text):
        parts = list(statements(list(lex(text)), self.malformed))
        if not parts:
            self.report(Token("", "", "", 1, 1), "empty-sql", "Empty migration", "Supply a SQL statement")
            return self
        trees = ast_statements(text, self.dialect, parts) if self.single else None
        if trees:
            self.backend = "sqlglot"
        for i, part in enumerate(parts):
            cursor = Cursor(part)
            verb = trees[i].key if trees else keyword(part[0])
            if verb == "create":
                cursor.take("create")
                self.create(cursor, part[0])
            elif verb == "alter" and cursor.take("alter", "table"):
                cursor.take("if", "exists")
                table = cursor.name()
                if table and cursor.rest():
                    self.alter(table, cursor.rest())
                else:
                    self.malformed(part[0])
            elif verb == "comment" and cursor.take("comment", "on"):
                if keyword(cursor.peek()) in ("table", "column", "index"):
                    self.comments += 1
        # Assess constraints after all columns, including later ALTERs, have been seen.
        for start, index, constraint in self.unique_checks:
            table = index.table
            if table in self.created_tables and table not in self.soft_tables and (constraint or not self.single):
                continue
            partial = (not self.single or self.dialect in {"auto", "pg", "sqlserver"})
            if partial and requires_live_row(index.condition):
                continue
            guards = [case_guard(key) for key in index.keys]
            if guards and all(col and requires_live_row(test) for test, col in guards):
                continue
            self.unguarded.append((index.name, table))
            self.report(start, "live-unique-index", "Unique index may block reuse after soft deletion",
                        "Use WHERE is_deleted = 0 on PG and SQL Server, or guard every key with CASE WHEN")
        return self

    def table_name(self, token):
        if token.value in self.reserved:
            self.bad_names.add(token.value)
            self.report(token, "reserved-table", f"Reserved table name: {token.value}",
                        "Prefix with the domain")

    @staticmethod
    def valid_list(items):
        if not isinstance(items, list) or not items:
            return False
        commas = [isinstance(item, Token) and item.raw == "," for item in items]
        return not (commas[0] or commas[-1] or any(a and b for a, b in zip(commas, commas[1:])))

    def create(self, cursor, start):
        if cursor.take("global"):
            if not cursor.take("temporary"):
                return self.malformed(start)
        elif not cursor.take("temporary"):
            cursor.take("temp")
        if cursor.take("table"):
            cursor.take("if", "not", "exists")
            table = cursor.name()
            if not table or not self.valid_list(cursor.peek()):
                return self.malformed(start)
            self.created_tables.add(table.value)
            self.table_name(table)
            for item in clauses(cursor.peek()):
                self.column(table, item)
            return

        unique = cursor.take("unique")
        clustered = cursor.take("clustered") or cursor.take("nonclustered")
        if cursor.take("index"):
            self.parse_create_index(cursor, start, unique)
        elif unique or clustered or any(keyword(t) in ("table", "index") for t in cursor.rest()[:4]):
            self.malformed(start)

    def parse_create_index(self, cursor, start, unique):
        cursor.take("concurrently")
        cursor.take("if", "not", "exists")
        name = cursor.name()
        if not name or not cursor.take("on"):
            return self.malformed(start)
        table = cursor.name()
        if cursor.take("using") and not cursor.name():
            return self.malformed(start)
        if not table or not self.valid_list(cursor.peek()):
            return self.malformed(start)
        keys = [expression(key) for key in clauses(cursor.peek())]
        tail = cursor.rest()[1:]
        condition = None
        for i, token in enumerate(tail):
            if keyword(token) == "where":
                if condition is not None or i + 1 == len(tail):
                    return self.malformed(start)
                condition = predicate(expression(tail[i + 1:]))
        self.add_index(start, name.value, table, keys, unique, condition)

    def add_index(self, start, name, table, keys, unique=True, condition=None, constraint=False):
        if not all(keys):
            return self.malformed(start)
        index = Index(name, table.value, unique, keys, condition)
        self.indexes.append(index)
        if unique:
            self.unique_checks.append((start, index, constraint))

    def constraint(self, table, item):
        cursor = Cursor(item)
        name = None
        if cursor.take("constraint"):
            name = cursor.name()
            if not name or not cursor.rest():
                return self.malformed(item[0])
        if not cursor.take("unique"):
            if keyword(cursor.peek()) not in ("foreign", "primary", "check", "exclude"):
                self.malformed(item[0])
            return
        if cursor.take("index") or cursor.take("key"):
            name = cursor.name() or name
        if not cursor.take("nonclustered"):
            cursor.take("clustered")
        if not self.valid_list(cursor.peek()):
            return self.malformed(item[0])
        keys = [expression(key) for key in clauses(cursor.peek())]
        label = name.value if name else f"unique_{item[0].line}_{item[0].col}"
        self.add_index(item[0], label, table, keys, constraint=True)

    def alter(self, table, items):
        self.table_name(table)
        adding = False
        for action in clauses(items):
            cursor = Cursor(action)
            explicit = False
            modify = cursor.take("modify")
            if modify:
                adding = False
                cursor.take("column")
            elif cursor.take("add"):
                adding = True
                explicit = cursor.take("column")
                cursor.take("if", "not", "exists")
            elif not adding or keyword(cursor.peek()) in ("alter", "drop", "rename", "change"):
                adding = False
                if keyword(action[0]) not in ("drop", "rename", "alter", "change") or len(action) < 2:
                    self.malformed(action[0] if isinstance(action[0], Token) else table)
                continue
            if not cursor.rest() or isinstance(cursor.peek(), list) and not self.valid_list(cursor.peek()):
                self.malformed(table)
                continue
            definitions = clauses(cursor.peek()) if isinstance(cursor.peek(), list) else [cursor.rest()]
            for item in definitions:
                self.column(table, item, explicit, modify)

    def column(self, table, item, explicit=False, modify=False):
        if len(item) < 2 or not name_token(item[0]):
            return self.malformed(item[0] if item and isinstance(item[0], Token) else table)
        token = item[0]
        if not explicit and keyword(item[1]) not in SQL_DATA_TYPES:
            if keyword(token) in TABLE_CONSTRAINT_STARTERS:
                return self.constraint(table, item)
            if keyword(token) in INLINE_INDEX_STARTERS and any(isinstance(t, list) for t in item):
                return
        if token.value == "is_deleted":
            self.soft_tables.add(table.value)
        for part in item[2:]:
            if keyword(part) == "unique":
                self.add_index(part, "unique_" + token.value, table, [expression([token])], constraint=True)
        name = f"{table.value}.{token.value}"
        if token.value in self.reserved and name not in ALLOWLIST:
            self.bad_names.add(name)
            self.report(token, "reserved-column", f"Reserved SQL column name: {name}",
                        "Use a descriptive compound name such as item_" + token.value)
        if not self.oracle:
            return
        words = list(map(keyword, item))
        not_null = next((i for i in range(1, len(words) - 1) if words[i:i + 2] == ["not", "null"]), None)
        if not_null is None:
            return
        for i in range(1, len(words)):
            if words[i] == "default" and empty_default(item, i):
                self.report(item[i], "oracle-empty-default",
                            "Oracle 禁止 DEFAULT '' NOT NULL 或 NOT NULL DEFAULT ''，可选文本应允许 NULL",
                            "Remove the empty default or allow NULL")
        if modify:
            self.report(item[not_null], "oracle-modify-not-null", "Oracle 禁止 MODIFY 重复声明 NOT NULL",
                        "Omit the redundant NOT NULL in MODIFY")


def unique_indexes(parsed):
    for index in parsed.indexes:
        if index.unique:
            yield (index.name, index.table), (index.keys, index.condition)


def validate_sql(label, data, *, defer_indexes=False):
    parsed = SqlParser(label.lower()).parse(data.decode("utf-8-sig"))
    if parsed.bad_names:
        sys.exit(f"{label} 表名或列名命中保留字：{', '.join(sorted(parsed.bad_names))}")
    if parsed.violations and parsed.violations[0]["rule"] == "empty-sql":
        sys.exit(f"{label} 方言产物为空或无可执行 SQL，停止回写")
    for issue in parsed.violations:
        if not defer_indexes or issue["rule"] != "live-unique-index":
            sys.exit(f'{label}:{issue["line"]}:{issue["column"]} {issue["message"]}')
    return parsed


def check_file(path, dialect):
    if path.suffix.lower() != ".sql":
        sys.exit("--check-file requires a .sql file")
    if dialect == "auto":
        folders = {"migration-" + key: key for key in DIALECTS}
        folders.update({"migration": "pg", "migration-og": "opengauss"})
        dialect = next((folders[p.name.lower()] for p in path.absolute().parents
                        if p.name.lower() in folders), "auto")
    parsed = SqlParser(dialect, single=True).parse(path.read_text(encoding="utf-8-sig"))
    issues = sorted(parsed.violations, key=lambda item: (item["line"], item["column"]))
    return dict(ok=not issues, file=str(path), dialect=dialect, backend=parsed.backend, violations=issues)


def audit(name, pg, outputs, *, diff):
    warnings = []
    # 旧版允许多段号，优先走 HEAD、发布清单和重复版本检查。
    if not re.fullmatch(r"V[0-9]+__[a-z0-9_]+\.sql", name) or int(name[1:].split("__")[0]) > 2147483647:
        warnings.append(f"{name} 不符合 SingleBaselineMigrationGuardTest 的单段整数版本和小写文件名规则")
    required = [(key, index) for key, index in unique_indexes(pg) if index[1] is not None]
    expected = pg.comments
    if diff:
        print("仅比较现有目标与重新生成的草稿，以下告警针对草稿。", file=sys.stderr)
    for dialect, (path, data) in zip(DIALECTS, outputs):
        label = DIALECTS[dialect]
        code = validate_sql(label, data, defer_indexes=True)
        for key in code.unguarded:
            if key not in dict(required):
                warnings.append(f"{label} {key[1]}.{key[0]} 缺少软删除唯一约束")
        actual = code.comments
        note = f"（移除 {expected - actual} 条，需核对元数据）" if actual < expected else ""
        print(f"[{label}] {path.parent.name}/{name}  COMMENT ON {actual}/{expected}{note}",
              file=sys.stderr if diff else sys.stdout)
        indexes = {}
        for key, index in unique_indexes(code):
            indexes[key] = index if key not in indexes else None
        for key, original in required:
            if not preserves_filter(indexes.get(key), original):
                clause = "WHERE is_deleted = 0" if original[1] == LIVE_FILTER else "PG WHERE"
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
    parser.add_argument("--check-file", type=Path, help="检查单个 SQL 文件，无需 Git 仓库")
    parser.add_argument("--dialect", choices=["auto", "pg", *DIALECTS])
    parser.add_argument("--json", action="store_true", help="输出单文件 JSON 诊断")
    parser.add_argument("name", nargs="?", metavar="Vn__description.sql", help="新增 PG 文件名或源路径，T 系列手工同步")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--dry-run", action="store_true", help="只读转换与检查，不写入目标")
    modes.add_argument("--diff", action="store_true", help="只读比较现有目标与重新生成的草稿")
    parser.add_argument("--strict", action="store_true", help="遇需人工修复的告警即失败，不写入目标")
    try:
        args = parser.parse_args()
        if args.check_file:
            if args.name or args.dry_run or args.diff or args.strict:
                parser.error("--check-file cannot be combined with migration arguments")
            result = check_file(args.check_file, args.dialect or "auto")
            if args.json:
                print(json.dumps(result, ensure_ascii=False))
            else:
                for v in result["violations"]:
                    print(f"{args.check_file}:{v['line']}:{v['column']} [{v['rule']}] "
                          f"{v['message']} | fix: {v['fixHint']}")
            sys.exit(0 if result["ok"] else 1)
        if not args.name or args.json or args.dialect:
            parser.error("supply a migration name or use --check-file")
        convert(args.name, dry_run=args.dry_run, diff=args.diff, strict=args.strict)
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
    except (OSError, UnicodeError) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
