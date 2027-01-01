"""Exercise convert-new.py with real temporary SQL files and small converters."""

import os
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

if __package__:
    from .git_fixture import git, git_env, snapshot
else:
    from git_fixture import git, git_env, snapshot

SCRIPT = Path(__file__).resolve().parents[1] / "skills/mugsun-db/scripts/convert-new.py"
DB = Path("mugsun-boot-core/src/main/resources/db")
JAVA = Path("mugsun-boot-core/src/main/java/db/migration")
DIALECTS = ("mysql", "dm", "oracle", "sqlserver", "opengauss")
CONVERTER = """
from pathlib import Path
import sys

source = Path({source!r})
out = Path({out!r})
if len(sys.argv) > 1:
    assert sys.argv[1:] == [str(source), str(out)]
out.parent.mkdir(parents=True, exist_ok=True)
out.write_bytes(source.read_bytes())
"""


class ConversionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir="/tmp")
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        self.repo = Path(tmp.name).resolve()
        os.chdir(self.repo)
        env = patch.dict(os.environ, git_env(self.repo), clear=True)
        env.start()
        self.addCleanup(env.stop)
        git(self.repo, "init", "-q")
        self.base = snapshot(self.repo, "a")
        git(self.repo, "update-ref", "HEAD", self.base)
        self.convert = runpy.run_path(str(SCRIPT))["convert"]
        self.source = DB / "migration/V21__a.sql"
        self.source.parent.mkdir(parents=True)
        self.source.write_bytes(b"select 1;")
        JAVA.mkdir(parents=True)
        self.outputs = []
        Path("scripts").mkdir()
        for dialect in DIALECTS:
            suffix = "og" if dialect == "opengauss" else dialect
            target = DB / f"migration-{suffix}" / self.source.name
            target.parent.mkdir()
            self.outputs.append(target)
            script = Path("scripts") / f"pg_to_{dialect}.py"
            script.write_text(CONVERTER.format(source=str(self.source), out=str(target)))
        Path("db").mkdir()
        Path("db/RELEASED-main.sha256").write_text("0" * 64 + "  V1__a.sql\n")

        for path in (self.source, *self.outputs):
            path.with_name("V1__a.sql").write_bytes(b"v1")

    def index_only(self, path):
        # Build a real index in the temporary fixture, with no file on disk.
        blob = git(self.repo, "hash-object", "-w", "--stdin", data="v1").stdout.strip()
        entry = f"100644 blob {blob}\t{path.name}\n"
        tree = git(self.repo, "mktree", data=entry).stdout.strip()
        git(self.repo, "read-tree", f"--prefix={path.parent}/", tree)
        self.addCleanup(git, self.repo, "reset", "HEAD", "--quiet")
        self.assertEqual(git(self.repo, "ls-files").stdout.strip(), str(path))
        self.assertFalse(path.exists())

    def assert_no_outputs(self):
        self.assertFalse(any(p.exists() for p in self.outputs))
        self.assertEqual(self.source.read_bytes(), b"select 1;")
        for path in (self.source, *self.outputs):
            self.assertEqual(path.with_name("V1__a.sql").read_bytes(), b"v1")

    def test_valid_six_directory_migration(self):
        self.convert(self.source.name)
        self.assertEqual([p.read_bytes() for p in self.outputs], [b"select 1;"] * 5)

    def test_worktree_duplicate_versions(self):
        for other in (self.source.with_name("V21__b.sql"), self.outputs[0].with_name("V21__b.sql"),
                      JAVA / "V21_0__a.java", JAVA / "V21.0__b.java"):
            with self.subTest(other=other):
                other.touch()
                with self.assertRaisesRegex(SystemExit, "迁移版本重复"):
                    self.convert(self.source.name)
                other.unlink()
                self.assert_no_outputs()

    def test_leading_trailing_zero_and_index_only_duplicates(self):
        self.source = self.source.rename(self.source.with_name("V20__a.sql"))
        for name in ("V020__b.sql", "V20_0__b.sql", "V020_00__b.sql"):
            with self.subTest(name=name):
                other = self.source.with_name(name)
                other.touch()
                with self.assertRaisesRegex(SystemExit, "迁移版本重复"):
                    self.convert(self.source.name)
                other.unlink()
        self.index_only(self.source.with_name("V20_0__b.sql"))
        with self.assertRaisesRegex(SystemExit, "迁移版本重复"):
            self.convert(self.source.name)

    def test_unstaged_and_index_only_java_migrations(self):
        other = JAVA / "V21__foo.java"
        other.touch()
        with self.assertRaisesRegex(SystemExit, "迁移版本重复"):
            self.convert(self.source.name)
        other.unlink()
        self.index_only(other)
        with self.assertRaisesRegex(SystemExit, "迁移版本重复"):
            self.convert(self.source.name)
        self.assert_no_outputs()

    def test_head_and_release_guard_normalize_trailing_zeros(self):
        self.index_only(self.source.with_name("V21__old.sql"))
        tree = git(self.repo, "write-tree").stdout.strip()
        git(self.repo, "update-ref", "HEAD", snapshot(self.repo, "b", tree=tree))
        with self.assertRaisesRegex(SystemExit, "HEAD"):
            self.convert("V21_0__b.sql")
        git(self.repo, "update-ref", "HEAD", self.base)
        Path("db/RELEASED-main.sha256").write_text("0" * 64 + "  V21__a.sql\n")
        with self.assertRaisesRegex(SystemExit, "RELEASED"):
            self.convert("V21_0__b.sql")

    def test_whitespace_output_stops_before_publication(self):
        with Path("scripts/pg_to_opengauss.py").open("a") as script:
            script.write(r"out.write_bytes(b' \t\n')" + "\n")
        with self.assertRaisesRegex(SystemExit, "方言产物为空"):
            self.convert(self.source.name)
        self.assert_no_outputs()

    def test_every_destination_rejects_existing_and_dangling_symlinks(self):
        existing = Path("unrelated.sql").absolute()
        existing.write_bytes(b"v1")
        missing = Path("missing.sql").absolute()
        for target in self.outputs:
            for referent in (existing, missing):
                with self.subTest(target=target, referent=referent):
                    target.symlink_to(referent)
                    with patch("shutil.copyfile") as prepare_converter:
                        with self.assertRaisesRegex(SystemExit, "符号链接"):
                            self.convert(self.source.name)
                        prepare_converter.assert_not_called()
                    self.assertTrue(target.is_symlink())
                    target.unlink()
                    self.assertEqual(existing.read_bytes(), b"v1")
                    self.assertFalse(missing.exists())
                    self.assert_no_outputs()

    def test_partial_write_rolls_back_current_and_previous(self):
        for position in (1, 4, 5):
            with self.subTest(position=position):
                self.check_rollback(position)

    def check_rollback(self, position):
        original = Path.open
        created = []

        def open_output(path, mode="r", *args, **kwargs):
            stream = original(path, mode, *args, **kwargs)
            if mode == "xb":
                created.append(path)
                if len(created) == position:
                    write = stream.write

                    def fail(data):
                        write(data[:1])
                        raise OSError("write failed")

                    stream.write = fail
            return stream

        with patch.object(Path, "open", open_output), self.assertRaisesRegex(OSError, "write failed"):
            self.convert(self.source.name)
        self.assertEqual(created, self.outputs[:position])
        self.assert_no_outputs()

    def test_exclusive_create_race_preserves_other_writers_file(self):
        original = Path.open

        def concurrent_create(path, mode="r", *args, **kwargs):
            if mode == "xb" and path == self.outputs[3]:
                path.write_bytes(b"v1")
            return original(path, mode, *args, **kwargs)

        with patch.object(Path, "open", concurrent_create), self.assertRaises(FileExistsError):
            self.convert(self.source.name)
        self.assertEqual([p for p in self.outputs if p.exists()], [self.outputs[3]])
        self.assertEqual(self.outputs[3].read_bytes(), b"v1")

    def preview(self, *args, expected=0):
        original = self.source.read_bytes()
        result = subprocess.run([sys.executable, "-IBS", str(SCRIPT), *args, str(self.source)],
                                cwd=self.repo, text=True, capture_output=True, timeout=20)
        self.assertEqual(result.returncode, expected, result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        self.assertEqual(self.source.read_bytes(), original)
        self.assertFalse(any(p.exists() or p.is_symlink() for p in self.outputs))
        return result

    def change_dialect(self, dialect, old, new):
        with Path(f"scripts/pg_to_{dialect}.py").open("a", encoding="utf-8") as script:
            script.write(f"out.write_text(out.read_text().replace({old!r}, {new!r}))\n")

    def test_dry_run_validates_all_five_targets_without_writes(self):
        result = self.preview("--dry-run", "--strict")
        for target in self.outputs:
            self.assertIn(f"{target.parent.name}/{target.name}", result.stdout)
        self.assert_no_outputs()

    def test_strict_rejects_dropped_live_row_filters(self):
        self.source.write_text("CREATE UNIQUE INDEX uk_v1 ON v1 (tenant_id, code) "
                               "WHERE is_deleted = 0;\n")
        for dialect in ("dm", "opengauss"):
            self.change_dialect(dialect, " WHERE is_deleted = 0", "")
        for result in (self.preview("--dry-run"), self.preview("--strict", expected=1)):
            for label in ("DM8", "openGauss"):
                self.assertRegex(result.stderr, rf"\[ACTION REQUIRED\] {label}.*WHERE is_deleted = 0")
        self.assertIn("--strict", result.stderr)

    def test_strict_rejects_oracle_empty_non_null_default(self):
        self.source.write_text("CREATE TABLE v1 (label VARCHAR(8));\n")
        self.change_dialect("oracle", "VARCHAR(8)", "VARCHAR2(8) DEFAULT '' NOT NULL")
        result = self.preview("--strict", expected=1)
        self.assertIn("Oracle", result.stderr)
        self.assertIn("DEFAULT '' NOT NULL", result.stderr)

    def test_oracle_parentheses_and_named_not_null_constraints(self):
        for i, clause in enumerate((
            "DEFAULT ('') NOT NULL",
            "NOT NULL DEFAULT (  ''  )",
            "DEFAULT '' CONSTRAINT nn_s NOT NULL",
            "DEFAULT ( '' ) CONSTRAINT nn_s NOT NULL",
        )):
            with self.subTest(clause=clause):
                column = f"s{i} VARCHAR(8)"
                self.source.write_text(f"CREATE TABLE v1 ({column});\n")
                self.change_dialect("oracle", column, f"s{i} VARCHAR2(8) {clause}")
                result = self.preview("--strict", expected=1)
                self.assertIn("Oracle 禁止 DEFAULT '' NOT NULL", result.stderr)

    def test_alter_checks_each_top_level_add(self):
        for actions in (
            'ADD COLUMN a INT, ADD COLUMN "mode" INT',
            'ADD COLUMN a VARCHAR(32) DEFAULT \'x,y\', ADD COLUMN "mode" INT',
            'ADD a DECIMAL(8,2), ADD b VARCHAR(8) DEFAULT \'v1,v1\', ADD "mode" INT',
            'DROP COLUMN a, ADD COLUMN IF NOT EXISTS "mode" INT',
            'ADD (a INT, b INT), ADD ("mode" INT)',
            'ADD a INT, "mode" INT',
        ):
            with self.subTest(actions=actions):
                self.source.write_text(f"ALTER TABLE t {actions};\n")
                self.assertIn("保留字：t.mode", self.preview("--strict", expected=1).stderr)

    def test_alter_ignores_quoted_actions_and_nested_commas(self):
        self.source.write_text("ALTER TABLE t ADD a DECIMAL(8,2), "
                               "ADD b VARCHAR(32) DEFAULT 'v1, ADD mode INT', "
                               'ADD "c,mode" INT, DROP COLUMN d;\n')
        self.preview("--strict", "--dry-run")

    def test_reserved_column_mode_is_rejected_before_writing(self):
        self.source.write_text("CREATE TABLE v1 (mode INTEGER);\n")
        result = self.preview("--strict", expected=1)
        self.assertIn("保留字", result.stderr)
        self.assertIn("mode", result.stderr)

    def test_strict_accepts_equivalent_case_for_each_live_row_key(self):
        predicate = "(tenant_id, code) WHERE is_deleted = 0"
        self.source.write_text(f"CREATE UNIQUE INDEX uk_v1 ON v1 {predicate};\n")
        expression = ("(CASE WHEN is_deleted = 0 THEN tenant_id END, "
                      "CASE WHEN is_deleted = 0 THEN code ELSE NULL END)")
        for dialect in ("dm", "opengauss"):
            self.change_dialect(dialect, predicate, expression)
        result = self.preview("--strict", "--dry-run")
        self.assertNotIn("ACTION REQUIRED", result.stderr)

    def test_strict_rejects_changed_or_missing_predicates_in_every_dialect(self):
        predicate = "(code) WHERE (is_deleted) = 0"
        self.source.write_text(f"CREATE UNIQUE INDEX uk_v1 ON v1 {predicate};\n"
                               "CREATE UNIQUE INDEX uk_v2 ON v1 (a) WHERE ((is_deleted = 0));\n")
        for dialect, replacement in (
            ("mysql", "(CASE WHEN is_deleted = 0 OR 1=1 THEN code END)"),
            ("dm", "(CASE WHEN is_deleted = 0 AND enabled = 1 THEN code END)"),
            ("oracle", "(code)"),
            ("sqlserver", "(code) WHERE is_deleted = 0 OR 1=1"),
            ("opengauss", "(code) WHERE is_deleted = 0 AND enabled = 1"),
        ):
            self.change_dialect(dialect, predicate, replacement)
            self.change_dialect(dialect, " WHERE ((is_deleted = 0))", "")
        result = self.preview("--strict", expected=1)
        for label in ("MySQL", "DM8", "Oracle", "SQL Server", "openGauss (OG)"):
            for index in ("uk_v1", "uk_v2"):
                self.assertIn(f"[ACTION REQUIRED] {label} v1.{index}", result.stderr)

    def test_compound_filters_require_all_clauses_and_keys(self):
        clause = "(a, b) WHERE is_deleted = 0 AND (enabled = 1 OR tag = 'v1')"
        self.source.write_text(f"CREATE UNIQUE INDEX uk_v1 ON v1 {clause};\n")
        condition = "is_deleted = 0 AND (enabled = 1 OR tag = 'v1')"
        first = f"CASE WHEN {condition} THEN a END"
        for dialect, replacement in (
            ("mysql", f"({first}, CASE WHEN is_deleted = 0 THEN b END)"),
            ("dm", f"({first}, b)"),
            ("oracle", f"({first}, CASE WHEN {condition} THEN b ELSE 0 END)"),
            ("sqlserver", clause.replace("v1", "V1")),
            ("opengauss", "(a, b) WHERE (is_deleted = 0 AND enabled = 1) OR tag = 'v1'"),
        ):
            self.change_dialect(dialect, clause, replacement)
        result = self.preview("--strict", expected=1)
        self.assertEqual(result.stderr.count("[ACTION REQUIRED]"), 5, result.stderr)

    def test_equivalent_compound_where_and_case_with_redundant_parentheses(self):
        clause = "(a, b) WHERE (((is_deleted) = (0)) AND (enabled = 1))"
        self.source.write_text(f"CREATE UNIQUE INDEX uk_v1 ON v1 {clause};\n")
        for dialect in ("opengauss", "sqlserver"):
            self.change_dialect(dialect, clause, "(a,b) WHERE is_deleted=0 AND enabled=1")
        for dialect in ("dm", "oracle", "mysql"):
            self.change_dialect(dialect, clause,
                                "((CASE WHEN (is_deleted=0 AND enabled=1) THEN a END), "
                                "CASE WHEN is_deleted=0 AND (enabled)=1 THEN (b) ELSE NULL END)")
        self.preview("--strict", "--dry-run")
