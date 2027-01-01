"""Generate a feature in an empty directory, then check every published file."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

if __package__:
    from .test_mcp_server import ROOT, call_tools
else:
    from test_mcp_server import ROOT, call_tools

CLI = ROOT / "scripts/mugsun-scaffold.mjs"
SQL = ROOT / "skills/mugsun-db/scripts/convert-new.py"


class ScaffoldTests(unittest.TestCase):
    def run_cli(self, *args):
        result = subprocess.run(["node", CLI, *args], cwd=self.root, capture_output=True,
                                text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def test_preview_apply_and_check_all_targets(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        recipes = self.run_cli("--list-recipes").splitlines()
        self.assertEqual(len(recipes), 8)
        self.assertIn("crud-standard", {line.split()[0] for line in recipes})
        args = ("--name", "purchase-order", "--recipe", "crud-standard",
                "--targets", "boot,pc,mobile", "--out", self.root, "--json")
        plan = json.loads(self.run_cli(*args, "--dry-run"))
        self.assertTrue(plan["dryRun"])
        self.assertEqual(list(self.root.iterdir()), [])
        applied = json.loads(self.run_cli(*args, "--apply"))
        self.assertFalse(applied["dryRun"])
        self.assertEqual({f["target"] for f in plan["files"]}, {"boot", "pc", "mobile"})
        self.assertCountEqual(applied["written"], [f["path"] for f in plan["files"]])
        self.assertEqual({str(p) for p in self.root.rglob("*") if p.is_file()}, set(applied["written"]))
        for file in plan["files"]:
            self.assertEqual(Path(file["path"]).read_text(), file["content"])

        calls = [("check_file", {"filePath": path}) for path in applied["written"]]
        _, reports = call_tools(self, self.root, calls)
        dialects = set()
        for report, path in zip(reports, applied["written"]):
            with self.subTest(path=Path(path).name):
                self.assertEqual(report["file"], path)
                self.assertEqual(report["violations"], [])
                self.assertTrue(report["ok"])
                if path.endswith(".sql"):
                    self.assertEqual(report["engine"], "convert-new")
                    check = subprocess.run([sys.executable, "-IBS", SQL, "--check-file", path, "--json"],
                                           cwd=self.root, capture_output=True, text=True, timeout=10)
                    self.assertEqual(check.returncode, 0, check.stderr)
                    parsed = json.loads(check.stdout)
                    self.assertTrue(parsed["ok"])
                    self.assertEqual(parsed["violations"], [])
                    self.assertEqual(parsed["dialect"], report["dialect"])
                    dialects.add(parsed["dialect"])
        self.assertEqual(dialects, {"pg", "mysql", "dm", "oracle", "opengauss", "sqlserver"})
        self.assertEqual(json.loads(self.run_cli(*args, "--apply"))["written"], [])
