"""Exercise the real Bash installer in isolated project directories."""

import json
import os
import shlex
import shutil
import subprocess
import tempfile
import unittest
from itertools import product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
INSTALL = ROOT / "scripts/install.sh"
SKILLS = ROOT / "skills"
STACK = {"mugsun-autopilot", "mugsun-boot", "mugsun-db", "mugsun-cloud", "mugsun-core", "mugsun-pc",
         "mugsun-ui", "mugsun-app", "mugsun-uniappx-sdk", "mugsun-track"}
PROTECTED = {"mugsun-app-build", "mugsun-app-ms-ui", "ms-ledger-driven-qa", "user-custom-skill"}
TOOLS = ("--tool", "codex", "--tool", "hbuilderx")
ALL = {p.name for p in SKILLS.glob("mugsun-*")}


class InstallTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="install test ")
        self.addCleanup(tmp.cleanup)
        self.project = Path(tmp.name).resolve()
        self.installer = INSTALL
        self.target = self.project / ".agents/skills"

    def install(self, *args, expected=0, env=None):
        result = subprocess.run([self.installer, *args], cwd=self.project, capture_output=True,
                                text=True, timeout=15, env=env)
        self.assertEqual(result.returncode, expected, result.stderr)
        return result.stdout.splitlines()

    def test_list_help_and_dry_run(self):
        self.assertTrue(self.install("--help"))
        lines = self.install("--group", "stack", "--list")
        self.assertEqual(set(lines), {f"{name}\tstack" for name in STACK})
        lines = self.install("--dry-run", "--tool", "all", "--skill", "mugsun-db")
        self.assertEqual(len(lines), 9)
        self.assertEqual(list(self.project.iterdir()), [])

    def test_harness_opt_ins_and_dry_run(self):
        help_text = "\n".join(self.install("--help"))
        for flag, relative in (("--with-mcp", ".mcp.json"), ("--with-hooks", ".claude/hooks.json")):
            self.assertIn(flag, help_text)
            project = self.project / ("s1 " + flag)
            args = ("--project", project, "--skill", "mugsun-db", flag)
            path = project / relative
            self.assertTrue(any(str(path) in line for line in self.install(*args, "--dry-run")))
            self.assertFalse(project.exists())
            self.install(*args)
            self.assertEqual(list(project.rglob("*.json")), [path])
            config = json.loads(path.read_text())
            if flag == "--with-mcp":
                self.assertEqual(config["mcpServers"]["mugsun"], {
                    "command": "node", "args": [str(ROOT / "mcp/mugsun-mcp-server.mjs")]})
            else:
                event, = config["hooks"]["PostToolUse"]
                self.assertEqual(event["matcher"], "Write|Edit|MultiEdit")
                self.assertEqual(shlex.split(event["hooks"][0]["command"]),
                                 ["node", str(ROOT / "scripts/post-edit-guard.mjs")])

    def test_harness_preserves_existing_entries_and_is_idempotent(self):
        args = ("--with-mcp", "--with-hooks", "--skill", "mugsun-db")
        mcp = self.project / ".mcp.json"
        hooks = self.project / ".claude/hooks.json"
        hooks.parent.mkdir()
        mcp.write_text('{"mcpServers":{"s1":{"command":"v1"}}}')
        hooks.write_text('{"hooks":{"PostToolUse":[{"matcher":"s1"}]}}')
        for _ in range(2):
            self.install(*args)
            entries = json.loads(mcp.read_text())["mcpServers"]
            self.assertEqual(set(entries), {"s1", "mugsun"})
            self.assertEqual(entries["s1"], {"command": "v1"})
            events = json.loads(hooks.read_text())["hooks"]["PostToolUse"]
            self.assertEqual(len(events), 2)
            self.assertEqual(events[0], {"matcher": "s1"})
        self.install(*args, "--clean")
        self.assertEqual(set(json.loads(mcp.read_text())["mcpServers"]), {"s1"})
        self.assertEqual(json.loads(hooks.read_text())["hooks"]["PostToolUse"], [{"matcher": "s1"}])

    def test_harness_rejects_links_and_invalid_json_before_install(self):
        args = ("--with-mcp", "--with-hooks", "--skill", "mugsun-db")
        mcp = self.project / ".mcp.json"
        folder = self.project / ".claude"
        for path in (mcp, folder):
            path.symlink_to(self.project / "s1")
            self.install(*args, expected=2)
            path.unlink()
        folder.mkdir()
        (folder / "hooks.json").write_text("{")
        self.install(*args, expected=2)
        self.assertFalse(mcp.exists())
        self.assertFalse(self.target.exists())

    def test_list_ignores_linked_tool_directory(self):
        linked = self.project / "linked"
        linked.mkdir()
        (self.project / ".agents").symlink_to(linked, target_is_directory=True)
        self.assertEqual(self.install("--list", "--skill", "mugsun-db"), ["mugsun-db\tstack"])
        self.install("--tool", "codex", expected=2)
        self.assertEqual(list(linked.iterdir()), [])

    def test_spaced_project_and_target_with_dangling_links(self):
        project = self.project / "project a"
        target = self.project / "target a" / "custom skills"
        args = ("--project", project, "--tool", "claude", "--target", target,
                "--skill", "mugsun-db")
        self.install(*args)
        paths = [directory / "mugsun-db" for directory in (project / ".claude/skills", target)]
        for path in paths:
            self.assertTrue((path / "scripts/convert-new.py").is_file())
        self.install(*args, "--symlink")
        for path in paths:
            self.assertTrue(path.is_symlink())
            path.unlink()
            path.symlink_to(self.project / "missing source")
        self.assertEqual(len(self.install(*args, "--clean", "--dry-run")), 2)
        self.assertTrue(all(p.is_symlink() and not p.exists() for p in paths))
        self.install(*args, "--clean")
        self.assertFalse(any(p.is_symlink() for p in paths))

    def test_unsafe_destinations_rejected_during_dry_run(self):
        alias = self.project / "alias"
        alias.symlink_to(ROOT, target_is_directory=True)
        for target in ("/", ROOT, ROOT / "scripts", ROOT / "new dir" / "skills",
                       alias / "scripts" / "nested"):
            with self.subTest(target=target):
                self.install("--dry-run", "--target", target, "--skill", "mugsun-db", expected=2)

    def test_copy_and_switch_to_link(self):
        self.install("--group", "stack")
        self.assertEqual({p.name for p in self.target.iterdir()}, STACK)
        db = self.target / "mugsun-db"
        script = "scripts/convert-new.py"
        self.assertFalse(db.is_symlink())
        self.assertEqual((db / script).read_bytes(), (SKILLS / db.name / script).read_bytes())
        self.install("--skill", db.name, "--symlink")
        self.assertTrue(db.is_symlink())
        self.assertEqual(db.resolve(), SKILLS / db.name)
        self.install("--skill", db.name)
        self.assertFalse(db.is_symlink())
        self.assertTrue((db / script).is_file())

    def test_failed_publish_restores_copy_and_symlink(self):
        tools = self.project / "bin"
        tools.mkdir()
        stub = tools / "mv"
        stub.write_text("""#!/bin/sh
case "$1" in */.mugsun-install.*/*) exit 37 ;; esac
exec "$REAL_MV" "$@"
""")
        stub.chmod(0o755)
        env = dict(os.environ, REAL_MV=shutil.which("mv"),
                   PATH=str(tools) + os.pathsep + os.environ["PATH"])
        dst = self.target / "mugsun-db"
        old = self.project / "old"
        old.mkdir()
        (old / "SKILL.md").write_text("v1")
        (old / "marker").write_text("v1")
        self.target.mkdir(parents=True)
        for linked, flags in product((False, True), ((), ("--symlink",))):
            with self.subTest(previous_link=linked, flags=flags):
                if linked:
                    dst.symlink_to(os.path.relpath(old, self.target))
                else:
                    shutil.copytree(old, dst)
                before = dst.lstat().st_ino
                self.install("--skill", dst.name, *flags, expected=37, env=env)
                self.assertEqual(dst.lstat().st_ino, before)
                self.assertEqual(dst.is_symlink(), linked)
                if linked:
                    self.assertEqual(dst.resolve(), old)
                self.assertEqual((dst / "SKILL.md").read_text(), "v1")
                self.assertEqual((dst / "marker").read_text(), "v1")
                self.assertEqual(list(self.target.iterdir()), [dst])
                self.install("--clean", "--skill", dst.name)

    def test_multi_tool_and_custom_targets(self):
        project = self.project / "project a"
        shared = project / ".agents/skills"
        custom = self.project / "custom"
        lines = self.install("--tool", "antigravity", "--tool", "codex", "--tool", "claude",
                             "--tool", "cursor", "--tool", "hbuilderx", "--project", project,
                             "--target", shared, "--target", custom, "--target", custom,
                             "--skill", "mugsun-plan", "--skill", "mugsun-db",
                             "--skill", "mugsun-plan", "--symlink")
        self.assertEqual(len(lines), 10)
        for directory in (shared, custom, project / ".claude/skills", project / ".cursor/skills",
                          project / ".hbuilderx/uni-agent/skills"):
            self.assertEqual({p.name for p in directory.iterdir()}, {"mugsun-plan", "mugsun-db"})
            self.assertTrue(all(p.is_symlink() for p in directory.iterdir()))

    def test_selective_clean(self):
        self.install("--group", "engineering", "--symlink")
        self.assertEqual({p.name for p in self.target.iterdir()}, ALL - STACK)
        self.install("--group", "stack")
        user = self.target / "user"
        user.mkdir()
        (user / "SKILL.md").write_text("v1")
        self.install("--clean", "--dry-run")
        self.assertTrue((self.target / "mugsun-db").is_dir())
        self.install("--clean", "--group", "stack")
        self.assertTrue((self.target / "mugsun-patrol").is_symlink())
        self.assertFalse((self.target / "mugsun-db").exists())
        self.install("--clean")
        self.assertEqual(list(self.target.iterdir()), [user])
        self.assertEqual((user / "SKILL.md").read_text(), "v1")
        self.assertTrue((SKILLS / "mugsun-patrol/scripts/run-patrol.sh").is_file())

    def test_clean_does_not_follow_links_or_remove_files(self):
        self.target.mkdir(parents=True)
        other = self.project / "other"
        other.mkdir()
        (other / "v1").touch()
        (self.target / "mugsun-db").symlink_to(other)
        (self.target / "mugsun-ui").symlink_to(self.project / "absent")
        (self.target / "mugsun-plan").write_text("v1")
        (self.target / "mugsun-patrol").mkdir()
        self.install("--clean")
        self.assertTrue((other / "v1").is_file())
        self.assertEqual({p.name for p in self.target.iterdir()}, {"mugsun-plan", "mugsun-patrol"})

    def test_reject_bad_input_before_writing(self):
        for args in (("--group", "bad"), ("--tool", "bad"), ("--skill", "../a"),
                     ("--skill", "mugsun-missing"), ("--project",), ("--target", ""),
                     ("--tool", "claude", "--tool", "invalid")):
            with self.subTest(args=args):
                self.install(*args, expected=2)
        self.assertEqual(list(self.project.iterdir()), [])

    def test_group_from_frontmatter_and_source_protection(self):
        # Use a disposable checkout for the destructive-operation guard.
        checkout = self.project / "checkout"
        self.installer = checkout / "scripts/install.sh"
        self.installer.parent.mkdir(parents=True)
        shutil.copy2(INSTALL, self.installer)
        sources = checkout / "skills"
        skill = sources / "mugsun-a/SKILL.md"
        skill.parent.mkdir(parents=True)
        skill.write_text("---\nname: mugsun-a\ndescription: a\nmetadata:\n"
                         "  group: 'engineering' # v1\n---\n  group: stack\n")
        self.assertEqual(self.install("--list", "--group", "engineering"),
                         ["mugsun-a\tengineering"])
        self.install("--clean", "--target", sources, expected=2)
        self.assertTrue(skill.is_file())

    def seed_projects(self):
        self.assertEqual(len(ALL), 20)
        self.assertFalse(ALL & (PROTECTED | {"mugsun-design"}))
        self.targets = (self.target, self.project / ".hbuilderx/uni-agent/skills")
        self.legacy_source = self.project / "legacy"
        self.legacy_source.mkdir()
        (self.legacy_source / "SKILL.md").write_text("v1")
        for target in self.targets:
            for name in PROTECTED:
                folder = target / name
                (folder / "references").mkdir(parents=True)
                (folder / "SKILL.md").write_text("v1")
                (folder / "references/a.md").write_text("v1")
            legacy = target / "mugsun-design"
            if target == self.target:
                shutil.copytree(self.legacy_source, legacy)
            else:
                legacy.symlink_to(self.legacy_source, target_is_directory=True)

    def snapshot_protected(self):
        snapshot = {}
        for folder in [self.legacy_source] + [t / n for t in self.targets for n in PROTECTED]:
            for path in [folder, *folder.rglob("*")]:
                info = path.lstat()
                snapshot[path] = (info.st_ino, info.st_mode, info.st_mtime_ns,
                                  path.read_bytes() if path.is_file() else None)
        return snapshot

    def check_targets(self, names):
        for target in self.targets:
            self.assertEqual({p.name for p in target.iterdir()}, names)
            for name in names & ALL:
                self.assertEqual((target / name / "SKILL.md").read_bytes(),
                                 (SKILLS / name / "SKILL.md").read_bytes())

    def test_prune_legacy_only_removes_retired_directory_and_link(self):
        self.seed_projects()
        before = self.snapshot_protected()
        args = ("--group", "all", "--prune-legacy", *TOOLS)
        preview = self.install(*args, "--dry-run")
        self.assertEqual(sum("prune-legacy" in line for line in preview), 2)
        self.check_targets(PROTECTED | {"mugsun-design"})
        self.assertTrue((self.targets[1] / "mugsun-design").is_symlink())
        self.install(*args)
        self.check_targets(PROTECTED | ALL)
        self.assertEqual(before, self.snapshot_protected())
        self.install("--clean", "--group", "all", *TOOLS)
        self.check_targets(PROTECTED)
        self.assertEqual(before, self.snapshot_protected())

    def test_clean_all_leaves_retired_skill_without_explicit_prune(self):
        self.seed_projects()
        before = self.snapshot_protected()
        self.install("--group", "all", *TOOLS, "--symlink")
        self.check_targets(PROTECTED | ALL | {"mugsun-design"})
        self.install("--clean", "--group", "all", *TOOLS)
        self.check_targets(PROTECTED | {"mugsun-design"})
        self.assertEqual((self.target / "mugsun-design/SKILL.md").read_text(), "v1")
        self.assertEqual((self.targets[1] / "mugsun-design").readlink(), self.legacy_source)
        self.assertEqual(before, self.snapshot_protected())
