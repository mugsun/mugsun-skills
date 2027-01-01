"""Run actual PostToolUse events and explicit one-file checks."""

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/post-edit-guard.mjs"


class HookTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root / ".git").mkdir()
        self.pc = self.root / "mugsun-pc"
        self.pc.mkdir()

    def invoke(self, *args, data="", status=0, env=None):
        result = subprocess.run([shutil.which("node"), SCRIPT, *args], cwd=self.root,
                                input=data if isinstance(data, str) else json.dumps(data),
                                text=True, capture_output=True, timeout=5, env=env)
        self.assertEqual(result.returncode, status, result.stderr)
        return result

    def silent(self, *args, **kwargs):
        result = self.invoke(*args, **kwargs)
        self.assertEqual((result.stdout, result.stderr), ("", ""))

    def test_hook_context_and_explicit_strict_json(self):
        cases = {
            "s1.vue": ("<template><el-dialog /></template>", "dialog-modal"),
            "s1.sql": ("DO $$ CREATE TABLE mode (user INT); $$;\nALTER TABLE s1 ADD mode INT;",
                       "reserved-column"),
            "S1.java": ("@Table class S1 {}", "base-entity"),
            "s1.uvue": ("<style>.s1 { display: grid; }</style>", "vapor-display"),
            "s1.ts": ("let s1: any", "no-explicit-any"),
            "s1.tsx": ("let s1: any", "no-explicit-any"),
            "s1.scss": (".s1 {color: #abc}", "no-hex"),
            "s1.css": (".s1 {color: #abc}", "no-hex"),
        }
        for name, (source, rule) in cases.items():
            with self.subTest(name=name):
                file = self.pc / name
                file.write_text(source)
                event = self.invoke(data={"tool_input": {"file_path": str(file)}})
                hook = json.loads(event.stdout)["hookSpecificOutput"]
                self.assertEqual(hook["hookEventName"], "PostToolUse")
                self.assertEqual(hook["additionalContext"], event.stderr.rstrip())
                result = self.invoke("--file", file, "--json", "--strict", status=1)
                self.assertEqual(event.stderr, result.stderr)
                report = json.loads(result.stdout)
                issue, = report["violations"]
                self.assertEqual(issue["rule"], rule)
                self.assertEqual(result.stderr, f"{file}:{issue['line']}:{issue['column']} [{rule}] "
                                 f"{issue['message']} | fix: {issue['fixHint']}\n")
                if file.suffix == ".sql":
                    self.assertEqual((issue["line"], issue["column"]), (2, 20))
                    self.assertEqual(report["engine"], "convert-new")

    def test_camel_case_clicks_and_safe_buttons_in_post_tool_use(self):
        file = self.pc / "s1.vue"
        payload = {"tool_input": {"file_path": str(file)}}
        file.write_text("""<template>
  <el-button @click="removeItem" />
  <ElButton @click="deleteRow(row)" />
  <el-button @click="resetPassword" />
  <ElButton @click="disableUser" />
</template>""")
        result = self.invoke("--strict", data=payload, status=1)
        context = json.loads(result.stdout)["hookSpecificOutput"]["additionalContext"]
        self.assertEqual(context, result.stderr.rstrip())
        self.assertEqual(len(context.splitlines()), 4)
        explicit = self.invoke("--file", file, "--strict", "--json", status=1)
        self.assertEqual(explicit.stderr, result.stderr)
        self.assertEqual(json.loads(explicit.stdout)["engine"], "builtin")
        for number, line in enumerate(context.splitlines(), 2):
            self.assertIn(f":{number}:3 [destructive-permission]", line)
        file.write_text("""<template>
  <ElButton @click="cancel" />
  <ElButton @click="handleSearch" />
  <ElButton type="danger" data-gate-ignore="shell" @click="cancel" />
  <ElButton v-perm="s1" @click="deleteRow" />
  <ElButton v-show="hasPerm(s1)" @click="removeItem" />
</template>""")
        self.silent("--strict", data=payload)

    def test_commented_java_is_silent(self):
        file = self.pc / "S1.java"
        file.write_text("""// import s1.mapper.S1Mapper;
@RestController class S1Controller {
    @Transactional void save() {
        /* ossClient.put(); */
        // httpClient.send();
    }
}""")
        self.silent("--strict", data={"tool_input": {"file_path": str(file)}})
        self.silent("--strict", "--file", file, "--json")

    def test_silent_skip_and_single_clean_file(self):
        for data in ("", "{", "null", "[]", {}, {"tool_input": {"path": 1}}, {"file_path": "s1.vue"}):
            self.silent("--strict", "--json", data=data)
        (self.pc / "s1.ts").write_text("let s1: any")
        for name in ("s1.md", "v1.ts", "s1.sql"):
            file = self.pc / name
            file.write_text({"s1.md": "let s1: any", "v1.ts": "let v1: number",
                             "s1.sql": "DO $v1$ CREATE TABLE mode (user INT); $v1$;"}[name])
            self.silent(data={"file_path": str(file)})
            self.silent("--file", file, "--strict", "--json")

    def test_project_detection_markers_and_explicit_override(self):
        source = self.root / "s1.ts"
        source.write_text("let s1: any")
        (self.root / "package.json").write_text('{"name":"s1"}')
        self.silent(data={"tool_input": {"path": source.name}})
        self.assertIn("no-explicit-any", self.invoke("--file", source).stderr)
        source.write_text("// Mugsun\nlet s1: any")
        self.assertIn("no-explicit-any", self.invoke(data={"file_path": source.name}).stderr)
        source.write_text("let s1: any")
        for name in ("package.json", "pom.xml", "manifest.json", "plugin.json"):
            manifest = self.root / name
            manifest.write_text('{"name":"mugsun-s1"}' if name.endswith(".json") else "<name>mugsun</name>")
            self.assertIn("no-explicit-any", self.invoke(data={"tool_input": {"path": source.name}}).stderr)
            manifest.unlink()

    def test_only_missing_python_uses_builtin_sql(self):
        file = self.pc / "s1.sql"
        file.write_text("CREATE TABLE s1 (mode INT);")
        env = dict(os.environ, PATH=str(self.root))
        result = self.invoke("--file", file, "--json", env=env)
        self.assertEqual(json.loads(result.stdout)["engine"], "builtin")
        stub = self.root / "python3"
        stub.write_text("#!/bin/sh\nexit 2\n")
        stub.chmod(0o755)
        result = self.invoke("--file", file, "--json", env=env)
        self.assertEqual(json.loads(result.stdout)["violations"][0]["rule"], "convert-new/execution")
