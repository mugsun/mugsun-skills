"""Run the actual patrol and report builder against isolated local probes."""

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

PATROL = Path(__file__).resolve().parents[1] / "skills/mugsun-patrol/scripts/run-patrol.sh"
GREEN = '{"totalRoutes":1,"passedRoutes":1,"failedRoutes":0,"issues":[]}'
SUREFIRE = "[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0"


def executable(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n" + body + "\n")
    path.chmod(0o755)


class PatrolTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="patrol test ")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.logs = self.root / ".patrol-logs"
        self.report = self.root / "PATROL_REPORT.md"
        boot = self.root / "mugsun-boot"
        self.pc = self.root / "mugsun-pc"
        tools = self.root / "bin"
        self.env = {
            "HOME": str(self.root), "MUGSUN_ROOT": str(self.root),
            "PATH": str(tools) + os.pathsep + os.environ["PATH"],
            "MENU": GREEN, "OFFLINE_TEST": "0",
        }
        executable(tools / "git", "exit 0")
        self.env["SUREFIRE"] = SUREFIRE
        executable(tools / "mvnd", r'''
case "$*" in
  *GuardTest*) echo "${GUARD_SUMMARY-$SUREFIRE}" ;;
  *DemoReadOnlyEndpointsTest*) echo "${CONTRACT_SUMMARY-$SUREFIRE}" ;;
  *-Pfast*) echo "${FAST_SUMMARY-$SUREFIRE}" ;;
esac
''')
        executable(tools / "curl", 'exit "$OFFLINE_TEST"')
        executable(tools / "date", "echo 20260101-120000")
        executable(tools / "pnpm", r'''
if [ "$*" = "run test:patrol" ] && [ -n "$MENU" ]; then
  printf '%s' "$MENU" > "$PATROL_REPORT_FILE"
fi
''')
        self.gates = [
            boot / "scripts/check-released-migrations.sh",
            boot / "scripts/ci/test_migration_guard.py",
            self.pc / "scripts/ci/check-offline-icons-vs-boot.sh",
            self.pc / "scripts/gate/check-wild-buttons-ast.mjs",
            self.pc / "scripts/gate/check-cross-stack-cdc.mjs",
            self.pc / "scripts/gate/run-security-scans.mjs",
        ]
        for gate in self.gates:
            gate.parent.mkdir(parents=True, exist_ok=True)
            if gate.suffix == ".sh":
                executable(gate, "exit 0")
            else:
                gate.touch()
        self.scanner = self.gates[-1]
        self.scanner.write_text("console.log('sast_err=0 canary=true')")

    def patrol(self, expected, *flags, runner=PATROL, cwd=None):
        result = subprocess.run(
            ["bash", str(runner), *flags], cwd=cwd or self.root, env=self.env,
            text=True, capture_output=True, timeout=20,
        )
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        self.assertNotIn("SyntaxError", result.stderr)
        self.assertNotIn("node:internal", result.stderr)
        return self.report.read_text() if self.report.exists() else result.stderr

    def test_auto_sibling_workspace_from_plugin_checkout(self):
        clone = self.root / "mugsun-skills"
        runner = clone / "skills/mugsun-patrol/scripts/run-patrol.sh"
        runner.parent.mkdir(parents=True)
        shutil.copy2(PATROL, runner)
        (clone / "plugin.json").write_text("{}")
        del self.env["MUGSUN_ROOT"]
        self.env["HOME"] = str(self.root / "home")
        report = self.patrol(0, runner=runner, cwd=self.root / "bin")
        self.assertIn("| 后端架构与 i18n 守卫 | PASS |", report)
        self.assertIn("| 前端 TypeScript", report)
        self.assertFalse((clone / self.report.name).exists())
        self.assertFalse((clone / ".patrol-logs").exists())

    def test_successful_maven_needs_evidence_per_probe(self):
        zero = SUREFIRE.replace("run: 1", "run: 0")
        for key, label, flags in [
            ("GUARD_SUMMARY", "后端架构与 i18n 守卫", ()),
            ("CONTRACT_SUMMARY", "后端契约清单", ()),
            ("FAST_SUMMARY", "后端全量快速单测", ("--with-fast",)),
        ]:
            for summary in [zero, f"{zero}\n[core] {zero}", "[INFO] BUILD SUCCESS"]:
                with self.subTest(key=key, summary=summary), patch.dict(self.env, {key: summary}):
                    report = self.patrol(2, "--target=boot", *flags)
                    self.assertRegex(report, rf"\| {label}[^|]*\| FAIL \|")
                    self.assertIn("0 tests executed", report)

    def test_surefire_counts_across_modules(self):
        zero = SUREFIRE.replace("run: 1", "run: 0")
        five = SUREFIRE.replace("run: 1", "run: 5")
        self.env["SUREFIRE"] = f"{zero}\n[core] {five}\n{zero}"
        report = self.patrol(0, "--target=boot")
        self.assertIn("| 后端架构与 i18n 守卫 | PASS |", report)
        self.assertRegex(report, r"\| 后端契约清单[^|]*\| PASS \|")

    def test_same_second_retention_only_prunes_owned_runs(self):
        self.logs.mkdir()
        old = []
        for i in range(11):
            run = self.logs / f"20250101-120000-{i:06d}"
            run.mkdir()
            (run / ".mugsun-patrol-run").write_text(run.name)
            os.utime(run, (i + 1, i + 1))
            old.append(run)

        unrelated = self.logs / "old\nfolder"
        spaced = self.logs / "old patrol logs"
        spaced.mkdir()
        (spaced / ".mugsun-patrol-run").write_text(spaced.name)
        os.utime(spaced, (0, 0))
        unmarked = self.logs / "20240101-120000-AAAAAA"
        linked = self.logs / "20240101-120000-BBBBBB"
        fake = self.logs / "20240101-120000-CCCCCC"
        outside = self.root / "outside"
        for directory in (unrelated, unmarked, fake, outside):
            directory.mkdir()
        linked.symlink_to(outside, target_is_directory=True)
        (outside / ".mugsun-patrol-run").write_text(linked.name)
        other = outside / "marker"
        other.write_text(fake.name)
        (fake / ".mugsun-patrol-run").symlink_to(other)
        for directory in (unrelated, unmarked, fake, outside):
            os.utime(directory, (0, 0))

        self.patrol(0)
        self.patrol(0)
        current = list(self.logs.glob("20260101-120000-*"))
        self.assertEqual(len(current), 2)
        for directory in current:
            self.assertEqual((directory / ".mugsun-patrol-run").read_text(), directory.name)
        self.assertEqual([p for p in old if p.exists()], old[3:])
        for directory in (unrelated, spaced, unmarked, fake, outside):
            self.assertTrue(directory.is_dir())
        self.assertTrue(linked.is_symlink())
        self.assertEqual(os.readlink(linked), str(outside))
        self.assertEqual((outside / ".mugsun-patrol-run").read_text(), linked.name)
        self.assertEqual(other.read_text(), fake.name)

    def test_symlink_root_rejected(self):
        outside = self.root / "outside"
        outside.mkdir()
        self.logs.symlink_to(outside, target_is_directory=True)
        self.assertIn(".patrol-logs", self.patrol(2))
        self.assertFalse(self.report.exists())
        self.assertEqual(list(outside.iterdir()), [])

    def test_each_missing_gate_is_named(self):
        for gate in self.gates:
            with self.subTest(gate=gate.name):
                saved = gate.with_suffix(".saved")
                gate.rename(saved)
                try:
                    report = self.patrol(2)
                    self.assertIn(gate.name, report)
                    self.assertIn("SKIPPED（未执行）", report)
                finally:
                    saved.rename(gate)

    def test_failed_scanner_beats_skips_even_with_clean_markers(self):
        self.scanner.write_text("console.log('sast_err=0 canary=true'); process.exitCode = 7")
        report = self.patrol(2)
        self.assertIn("[FAIL] scripts/gate/run-security-scans.mjs", report)
        self.assertIn("exit=7", report)
        self.gates[3].unlink()
        report = self.patrol(2, "--with-pruning")
        self.assertIn("| FAIL | 门禁失败", report)
        self.assertIn("check-module-pruning.sh", report)
        self.assertIn(self.gates[3].name, report)

    def test_scanner_needs_both_complete_markers(self):
        for output in ("sast_err=0", "sast_err=01 canary=true", "sast_err=0 canary=trueish"):
            with self.subTest(output=output):
                self.scanner.write_text(f"console.log('{output}')")
                self.assertIn("[FAIL] scripts/gate/run-security-scans.mjs", self.patrol(2))

    def test_bad_or_absent_menu_reports_are_execution_errors(self):
        for value in ("", "{", "{}", GREEN.replace("[]", "null"), GREEN.replace(":1", ':"1"'),
                      GREEN.replace(":1", ":1e400"), GREEN.replace("Routes\":1", "Routes\":0", 1),
                      '{"totalRoutes":1,"passedRoutes":0,"failedRoutes":1,"issues":[]}'):
            with self.subTest(menu=value):
                self.env["MENU"] = value
                report = self.patrol(2)
                self.assertIn("menu-patrol.json", report)
                self.assertIn("| ERROR |", report)
                self.assertIn("P0 = 1", report)

    def test_zero_negative_and_inconsistent_route_counts(self):
        for total, passed, failed in ((0, 0, 0), (1, 2, -1), (2, 1, 0), (1, 0.5, 0.5)):
            with self.subTest(total=total, passed=passed, failed=failed):
                self.env["MENU"] = json.dumps(dict(totalRoutes=total, passedRoutes=passed,
                                                   failedRoutes=failed, issues=[]))
                report = self.patrol(2)
                self.assertIn("| ERROR |", report)
                self.assertIn("P0 = 1", report)

    def test_invalid_issue_cannot_crash_rendering(self):
        for detail in ({"title": {"toString": None}}, {"httpErrors": [{"toString": None}]}):
            with self.subTest(detail=detail):
                self.env["MENU"] = json.dumps(dict(totalRoutes=1, passedRoutes=0, failedRoutes=1,
                                                   issues=[dict(route="/a", **detail)]))
                self.assertIn("P0 = 1", self.patrol(2))

    def test_menu_disappears_before_report_builder_reads_it(self):
        self.env["REAL_NODE"] = shutil.which("node")
        executable(self.root / "bin/node", r'''
if [ "$1" = "-" ] && [ "$2" = "$HOME/PATROL_REPORT.md" ]; then
  mv "$HOME"/.patrol-logs/*/menu-patrol.json "$HOME/removed.json" || exit 8
fi
exec "$REAL_NODE" "$@"
''')
        report = self.patrol(2)
        self.assertEqual((self.root / "removed.json").read_text(), GREEN)
        self.assertIn("menu-patrol.json", report)
        self.assertIn("P0 = 1", report)

    def test_valid_issue_and_no_fail_override(self):
        self.env["MENU"] = (
            '{"totalRoutes":1,"passedRoutes":0,"failedRoutes":1,'
            '"issues":[{"route":"/a","title":"a","consoleErrors":["error"]}]}'
        )
        self.assertIn("P1 = 1", self.patrol(1))
        self.assertIn("P1 = 1", self.patrol(0, "--no-fail"))

    def test_audit_disabled_missing_ready_and_offline(self):
        self.assertIn("| DISABLED |", self.patrol(0))
        report = self.patrol(2, "--with-audit")
        self.assertIn("MISSING_PREREQ", report)
        self.assertIn("playwright.audit.config.ts", report)
        (self.pc / "playwright.audit.config.ts").touch()
        self.assertIn("全组交互通过", self.patrol(0, "--with-audit"))
        self.env["OFFLINE_TEST"] = "1"
        self.assertIn("| DISABLED |", self.patrol(0))
        self.assertIn("MISSING_PREREQ", self.patrol(2, "--with-audit"))


class PatrolLayoutTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="patrol layout ")
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name).resolve()
        self.project = self.work / "project with spaces"
        self.project.mkdir()
        self.report = self.project / "PATROL_REPORT.md"
        self.commands = self.work / "calls"
        tools = self.work / "tools"
        tools.mkdir()
        self.env = dict(PATH=str(tools) + os.pathsep + os.environ["PATH"],
                        HOME=str(self.work), GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
                        CALLS=str(self.commands))
        for cmd in ("mvnd", "mvn", "pnpm", "curl"):
            file = tools / cmd
            body = f'echo "{cmd}" >> "$CALLS"\n'
            if cmd in ("mvnd", "mvn"):
                body += f'echo "{SUREFIRE}"\n'
            executable(file, body + ("exit 7" if cmd == "curl" else "exit 0"))
        self.git("init", "-q")
        self.runner = self.install(".agents/skills")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.project, env=self.env, check=True,
                       capture_output=True)

    def install(self, base):
        path = self.project / base / "mugsun-patrol/scripts/run-patrol.sh"
        path.parent.mkdir(parents=True)
        shutil.copy2(PATROL, path)
        return path

    def invoke(self, *args, runner=None, expect=0, cwd=None, **env):
        result = subprocess.run(["bash", str(runner or self.runner), "--offline", *args],
                                cwd=cwd or self.project, env={**self.env, **env}, text=True,
                                capture_output=True, timeout=20)
        self.assertEqual(result.returncode, expect, result.stderr + result.stdout)
        self.assertNotIn("node:internal", result.stderr)
        return result.stderr

    def test_auto_installed_git_only(self):
        self.invoke()
        report = self.report.read_text()
        self.assertIn("git diff --check", report)
        self.assertIn("P0 = 0", report)
        self.assertIn("| N/A |", report)
        self.assertFalse((self.project / ".agents/.patrol-logs").exists())
        self.assertFalse(self.commands.exists())

    def test_auto_installer_symlinks_stay_in_project(self):
        clone = self.work / "clone/mugsun-skills"
        installer = clone / "scripts/install.sh"
        installer.parent.mkdir(parents=True)
        shutil.copy2(PATROL.parents[3] / "scripts/install.sh", installer)
        shutil.copytree(PATROL.parents[1], clone / "skills/mugsun-patrol")
        (clone / "plugin.json").write_text("{}")
        shutil.rmtree(self.runner.parents[1])
        subprocess.run(["bash", str(installer), "--skill", "mugsun-patrol", "--symlink",
                        "--tool", "all"], cwd=self.project, env=self.env,
                       check=True, capture_output=True, timeout=15)
        for tool in ("agents", "claude", "cursor", "trae", "qoder", "windsurf",
                     "cline", "roo", "hbuilderx/uni-agent"):
            with self.subTest(tool=tool):
                skill = self.project / f".{tool}/skills/mugsun-patrol"
                self.assertTrue(skill.is_symlink())
                runner = os.path.relpath(skill / "scripts/run-patrol.sh", self.work)
                self.invoke(runner=runner, cwd=self.work)
                self.assertIn("git diff --check", self.report.read_text())
                self.report.unlink()
                self.assertFalse((clone / self.report.name).exists())
                self.assertFalse((clone / ".patrol-logs").exists())

    def test_auto_hbuilderx_copy(self):
        runner = self.install(".hbuilderx/uni-agent/skills")
        self.invoke(runner=runner, cwd=self.work)
        self.assertIn("git diff --check", self.report.read_text())
        self.assertFalse((self.project / ".hbuilderx/uni-agent" / self.report.name).exists())

    def test_claude_and_final_script_symlinks(self):
        script = self.install(".claude/skills")
        link = self.work / "bin" / "alias"
        link.parent.mkdir()
        link.symlink_to(os.path.relpath(script, link.parent))
        alias = self.work / "patrol"
        alias.symlink_to(link)
        self.invoke(runner=alias)
        self.assertTrue(self.report.is_file())
        self.assertFalse((self.work / "PATROL_REPORT.md").exists())

    def test_git_check_flags_staged_whitespace(self):
        (self.project / "a.txt").write_bytes(b"v1 \n")
        self.git("add", "a.txt")
        self.invoke("--single-repo", expect=2)
        self.assertIn("P0 = 1", self.report.read_text())
        self.invoke("--target=project", "--no-fail")
        self.assertIn("P0 = 1", self.report.read_text())

    def test_report_error_is_clean_even_with_no_fail(self):
        error = self.invoke("--no-fail", expect=2, REPORT_FILE="missing/report.md")
        self.assertIn("REPORT_FILE", error)
        self.assertNotIn("ENOENT", error)
        self.assertFalse((self.project / ".patrol-logs").exists())

    def test_linked_report_is_rejected_without_overwriting(self):
        original = self.project / "existing.md"
        original.write_text("v1")
        self.report.symlink_to(original)
        self.assertIn("REPORT_FILE", self.invoke(expect=2))
        self.assertEqual(original.read_text(), "v1")
        self.assertTrue(self.report.is_symlink())

    def test_project_git_check_covers_unstaged_changes(self):
        path = self.project / "b.txt"
        path.write_bytes(b"v1\n")
        self.git("add", "b.txt")
        path.write_bytes(b"v1 \n")
        self.invoke(expect=2)
        self.assertIn("P0 = 1", self.report.read_text())

    def test_explicit_and_auto_single_targets(self):
        for mode, wanted, forbidden in [("boot", "mvnd", "pnpm"), ("pc", "pnpm", "mvnd")]:
            with self.subTest(mode=mode):
                folder = self.project / ("mugsun-" + mode)
                folder.mkdir()
                self.addCleanup(shutil.rmtree, folder, True)
                # Missing required gates stay red even if the other stack is absent.
                for args, overrides in [((), {}), (("--target=" + mode,), {mode.upper() + "_DIR": folder.name})]:
                    self.invoke(*args, expect=2, **overrides)
                    self.assertIn("P0 = 1", self.report.read_text())
                    self.assertIn("| N/A |", self.report.read_text())
                    self.assertIn(wanted, self.commands.read_text())
                    self.assertNotIn(forbidden, self.commands.read_text())
                    self.commands.unlink()
                folder.rmdir()

    def test_explicit_scope_never_downgrades_to_generic(self):
        for arg in ("--target=both", "--all-repos", "--require-live", "--with-audit",
                    "--with-fast", "--with-pruning", "--with-mutation", "--target=other"):
            with self.subTest(arg=arg):
                self.assertIn("ERROR", self.invoke(arg, expect=2))
                self.assertFalse(self.report.exists())
        self.assertIn("BOOT_DIR", self.invoke(expect=2, BOOT_DIR="absent"))

    def test_sibling_layout_and_custom_report(self):
        installed = self.install("mugsun-skills")
        for target in ("mugsun-boot", "mugsun-pc"):
            (self.project / target).mkdir()
        self.invoke("--no-fail", runner=installed, REPORT_FILE="custom report.md")
        self.assertIn("P0 = 1", (self.project / "custom report.md").read_text())
        self.assertIn("mvnd", self.commands.read_text())
        self.assertIn("pnpm", self.commands.read_text())
