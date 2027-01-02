"""Exercise the same isolated, standard-library-only validator used by CI."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from runpy import run_path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/validate_skills.py"

ROOT = SCRIPT.parents[1]
STACK = "autopilot boot db cloud core pc ui app uniappx-sdk track".split()
ENGINEERING = "plan spec roadmap tdd debug patrol audit doc article commit".split()
REQUIRED = '\nlicense: MIT\nmetadata:\n  author: mugsun\n  version: "2.0.0"\n  group: '


class SkillTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.changelog = self.root / "CHANGELOG.md"
        self.changelog.touch()
        (self.root / "tests").mkdir()
        self.plugin = self.root / "plugin.json"
        self.market = self.root / ".claude-plugin/marketplace.json"
        self.market.parent.mkdir()
        self.plugin.write_bytes((ROOT / "plugin.json").read_bytes())
        for relative in (".mcp.json", "hooks/hooks.json", "mcp/mugsun-mcp-server.mjs",
                         "scripts/post-edit-guard.mjs"):
            target = self.root / relative
            target.parent.mkdir(exist_ok=True)
            target.write_bytes((ROOT / relative).read_bytes())
        self.data = json.loads((ROOT / ".claude-plugin/marketplace.json").read_text())
        self.groups = {entry["name"]: entry for entry in self.data["plugins"]}
        for group, names in (("stack", STACK), ("engineering", ENGINEERING)):
            paths = self.groups["mugsun-" + group]["skills"]
            self.assertCountEqual(paths, ["./skills/mugsun-" + name for name in names])
            for path in paths:
                folder = self.root / path
                folder.mkdir(parents=True)
                fields = f"name: {folder.name}\ndescription: v1" + REQUIRED + group
                (folder / "SKILL.md").write_text(f"---\n{fields}\n---\n", encoding="utf-8")
        self.save_market()
        self.skill = self.root / "skills/mugsun-boot/SKILL.md"
        self.fields = "name: mugsun-boot\ndescription: v1"

    def save_market(self):
        self.market.write_text(json.dumps(self.data), encoding="utf-8")

    def validate(self, fields, expected=1, body="", *, group="stack"):
        if group is not None:
            fields += REQUIRED + group
        self.skill.write_text("---\n" + fields + "\n---\n" + body, encoding="utf-8")
        result = subprocess.run(
            [sys.executable, "-IBS", str(SCRIPT)], cwd=self.root, text=True, capture_output=True
        )
        self.assertEqual(result.returncode, expected, result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        return result.stderr if expected else result.stdout

    def test_rejects_malformed_yaml_and_non_string_or_blank_descriptions(self):
        for value in ("[", "   ", "'   '", '""', "null", "true", "42", "[]", "# a", "|",
                      "|\n   ", ">\n    a\n  b", "a: b", "a\n  b: c", '"a', "'a", "'a' b",
                      '"a" b', "{a: b}", "*a", "a\nbad line", '"\\t"', '"\\u0020"',
                      "0x10", "a\0b", "a\tb", "|\n    \n  a"):
            with self.subTest(description=value):
                error = self.validate("name: mugsun-boot\ndescription: " + value)
                self.assertIn("mugsun-boot/SKILL.md", error)

    def test_rejects_duplicate_keys_name_mismatch_and_missing_fields(self):
        for fields in ("name: mugsun-b\ndescription: a", "description: a", "name: mugsun-boot",
                       "name: mugsun-boot\nname: mugsun-boot\ndescription: a",
                       "name: mugsun-boot\ndescription: a\ndescription: b",
                       "name: mugsun-boot\ndescription: a\nother: a\nother: b"):
            with self.subTest(fields=fields):
                self.assertIn("mugsun-boot/SKILL.md", self.validate(fields))

    def test_quoted_block_and_plain_values_ignore_tests_directory(self):
        for value in ("a", "a # b", "'a: b'", "'a''b'", '"a: # b"', "|\n  a", ">-\n  a\n  b"):
            with self.subTest(description=value):
                output = self.validate("name: mugsun-boot\ndescription: " + value, 0)
                self.assertIn("validated 20 skills", output)

    def test_changelog_width_is_in_characters(self):
        fields = "name: mugsun-boot\ndescription: a"
        self.changelog.write_text("字" * 80 + "\n", encoding="utf-8")
        self.validate(fields, 0)
        self.changelog.write_text("a\n" + "字" * 81, encoding="utf-8")
        self.assertIn("CHANGELOG.md:2:", self.validate(fields))

    def test_optional_fields_and_metadata(self):
        fields = self.fields + """
license: MIT
allowed-tools: Bash(git:*) Read
compatibility: Python 3
metadata:
  author: mugsun
  version: "2.0.0"
  group: 'stack' # local plugin
  extra: >-
    a
    b"""
        self.validate(fields, 0, group=None)
        # Check the parser independently so a missing group cannot mask invalid YAML.
        parse = run_path(str(SCRIPT))["frontmatter"]
        self.assertEqual(parse("---\n" + fields + "\n---\n")[0]["metadata"]["extra"], "a b")
        for extra in ("other: a", "license: false", "allowed-tools: [a]",
                      "compatibility: 12", 'license: "a\\u0000b"', "license: 2025-01-01",
                      "metadata: {}", "metadata: a", "metadata:", "metadata: &a",
                      "metadata:\n  a: b\n  a: c", "metadata:\n  a: b\n  'a': c",
                      "metadata:\n  a:\n    b: c", "metadata:\n  a: b\n    c: d",
                      "metadata:\n  a: true", "metadata:\n  a: 1.5", "metadata:\n  a: !str b",
                      "metadata:\n  a: *b", "metadata:\n  a: &b c", "metadata:\n  a: [b]",
                      "metadata:\n  a: {b: c}", "metadata:\n  a: b\nmetadata:\n  b: c"):
            with self.subTest(extra=extra):
                with self.assertRaises(ValueError):
                    parse("---\n" + self.fields + "\n" + extra + "\n---\n")

    def test_metadata_boundaries(self):
        fields = self.fields + REQUIRED + "stack"
        self.validate(fields, 0, group=None)
        for invalid in (self.fields, fields.replace("group: stack", "group: v1"),
                        fields.replace("  group: stack", ""), fields.replace("MIT", "v1"),
                        fields.replace("author: mugsun", "author: v1"),
                        fields.replace('"2.0.0"', '"2.0"'), fields + "\n  version: v1",
                        fields + "\n  extra:\n    nested: v1", fields + "\n  extra: 2.0",
                        fields + "\ngroup: stack"):
            with self.subTest(fields=invalid):
                self.assertIn("mugsun-boot/SKILL.md", self.validate(invalid, group=None))

    def test_string_lengths(self):
        for key, limit in (("description", 1024), ("compatibility", 500)):
            start = "name: mugsun-boot\n" if key == "description" else self.fields + "\n"
            fields = start + key + ": " + "字" * limit
            self.validate(fields, 0)
            self.assertIn(key, self.validate(fields + "a"))

    def test_engineering_limits_include_header_and_utf8_bytes(self):
        self.skill = self.root / "skills/mugsun-plan/SKILL.md"
        self.check_entry_limits("name: mugsun-plan\ndescription: v1", "engineering")

    def test_stack_limits_include_header_and_utf8_bytes(self):
        self.check_entry_limits(self.fields, "stack")

    def check_entry_limits(self, fields, group):
        self.validate(fields, 0, group=group)
        header = self.skill.read_bytes()
        lines = "a\n" * (80 - header.count(b"\n"))
        self.validate(fields, 0, lines, group=group)
        self.assertIn("80", self.validate(fields, body=lines + "a\n", group=group))
        body = "字" + "a" * (6000 - len(header) - 3)
        self.validate(fields, 0, body, group=group)
        self.assertIn("6000", self.validate(fields, body=body + "a", group=group))

    def test_names_and_root_layout(self):
        stray = self.root / "mugsun-design"
        stray.mkdir()
        self.assertIn("根目录", self.validate(self.fields))
        stray.rmdir()
        paths = self.groups["mugsun-stack"]["skills"]
        index = paths.index("./skills/mugsun-boot")
        for name in ("mugsun-A", "mugsun-a-", "mugsun--a", "mugsun-a_b",
                     "mugsun-" + "a" * 58, "mugsun-" + "a" * 57):
            self.skill = self.skill.parent.rename(self.skill.parent.with_name(name)) / "SKILL.md"
            paths[index] = "./skills/" + name
            self.save_market()
            fields = f"name: {name}\ndescription: a"
            if len(name) == 64:
                self.validate(fields, 0)
            else:
                self.assertIn("name", self.validate(fields))

    def test_root_skill_alias_rejected(self):
        alias = self.root / "mugsun-boot"
        alias.symlink_to("skills/mugsun-boot", target_is_directory=True)
        self.assertIn("mugsun-boot: 根目录", self.validate(self.fields))
        alias.unlink()
        self.validate(self.fields, 0)

    def test_reference_paths(self):
        refs = self.skill.parent / "references"
        refs.mkdir()
        (refs / "a.md").write_text("v1")
        self.validate(self.fields, 0, "[a](./references/a.md#b)\n`references/a.md`")
        for path in ("[a](references/b.md)", "[a]: ./references/b.md",
                     "[a](./references/missing.md#section)", "\x60references/b.md\x60"):
            with self.subTest(path=path):
                self.assertIn("references/", self.validate(self.fields, body=path))

    def test_parent_paths_rejected_in_skill_and_references(self):
        refs = self.skill.parent / "references"
        refs.mkdir()
        doc = refs / "a.md"
        for path in ("[a](references/../SKILL.md)", "../mugsun-skills/skills/mugsun-db",
                     "[a](../../mugsun-db/SKILL.md)", "[a](%2e%2e/a.md)"):
            with self.subTest(path=path):
                doc.write_text("v1")
                self.assertIn("../", self.validate(self.fields, body=path))
                doc.write_text(path)
                self.assertIn("a.md", self.validate(self.fields))

    def test_marketplace_coverage_and_group(self):
        self.assertIn("metadata.group", self.validate(self.fields, group="engineering"))
        stack = self.groups["mugsun-stack"]["skills"]
        engineering = self.groups["mugsun-engineering"]["skills"]
        original = stack.copy()
        cases = [original[:-1], original + original[:1], original[1:] + [original[1]]]
        for bad in ("./skills/mugsun-a", "./mugsun-boot", "./skills/../skills/mugsun-boot", None):
            cases.append([bad] + original[1:])
        for entries in cases:
            with self.subTest(entries=entries):
                stack[:] = entries
                self.save_market()
                self.assertIn("marketplace.json", self.validate(self.fields))
        stack[:] = original
        stack[0], engineering[0] = engineering[0], stack[0]
        self.save_market()
        self.assertIn("metadata.group", self.validate(self.fields))
        stack[0], engineering[0] = engineering[0], stack[0]
        engineering[0] = stack[0]
        self.save_market()
        self.assertIn("重复", self.validate(self.fields))

    def test_marketplace_requires_owner_source_and_strict_false(self):
        for obj, key, value in ((self.data, "owner", "v1"),
                                (self.groups["mugsun-stack"], "source", "v1"),
                                (self.groups["mugsun-engineering"], "strict", True)):
            with self.subTest(key=key):
                original = obj[key]
                obj[key] = value
                self.save_market()
                self.assertIn(key, self.validate(self.fields))
                obj[key] = original

    def test_plugin_author_object(self):
        plugin = json.loads(self.plugin.read_text())
        self.assertEqual(plugin["author"], {"name": "mugsun"})
        self.validate(self.fields, 0)
        for author in ("mugsun", {"name": "v1"}, {}, None):
            with self.subTest(author=author):
                plugin["author"] = author
                self.plugin.write_text(json.dumps(plugin))
                self.assertIn("author", self.validate(self.fields))

    def test_harness_missing_and_malformed_files(self):
        for relative in (".mcp.json", "hooks/hooks.json", "mcp/mugsun-mcp-server.mjs",
                         "scripts/post-edit-guard.mjs"):
            with self.subTest(path=relative):
                file = self.root / relative
                saved = file.rename(file.with_suffix(".bak"))
                self.assertIn(relative, self.validate(self.fields))
                file.symlink_to(saved)
                self.assertIn(relative, self.validate(self.fields))
                file.unlink()
                if file.suffix == ".json":
                    for text in ("{", "[]", "{}", '{"hooks":{"PostToolUse":[]}}',
                                 '{"mcpServers":{"mugsun":{}}}'):
                        file.write_text(text)
                        self.assertIn(relative, self.validate(self.fields))
                saved.replace(file)

    def test_harness_paths_commands_and_linked_parents(self):
        original = json.loads(self.plugin.read_text())
        for field in ("hooks", "mcpServers"):
            for path in ("../v1", "./v1/../s1", "/v1", None):
                self.plugin.write_text(json.dumps({**original, field: path}))
                self.assertIn(field, self.validate(self.fields))
        self.plugin.write_text(json.dumps(original))
        for relative, old in ((".mcp.json", "mugsun-mcp-server.mjs"),
                              (".mcp.json", "node"), ("hooks/hooks.json", "post-edit-guard.mjs"),
                              ("hooks/hooks.json", "Write|Edit|MultiEdit")):
            file = self.root / relative
            source = file.read_text()
            file.write_text(source.replace(old, "s1"))
            self.assertIn(relative, self.validate(self.fields))
            file.write_text(source)
        config = self.root / ".mcp.json"
        original_config = config.read_text()
        entry = "${CLAUDE_PLUGIN_ROOT}/mcp/mugsun-mcp-server.mjs"
        self.assertIn(entry, original_config)
        for invalid in ("./mcp/mugsun-mcp-server.mjs", "${CLAUDE_PLUGIN_ROOT}/../s1", "${CLAUDE_PLUGIN_ROOT}/missing"):
            config.write_text(original_config.replace(entry, invalid))
            self.assertIn(".mcp.json", self.validate(self.fields))
        config.write_text(original_config)
        server = self.root / "mcp/mugsun-mcp-server.mjs"
        saved_server = server.rename(server.with_suffix(".saved"))
        self.assertIn("文件缺失", self.validate(self.fields))
        server.symlink_to(saved_server)
        self.assertIn("符号链接", self.validate(self.fields))
        server.unlink()
        saved_server.rename(server)
        for name in ("hooks", "scripts", "mcp"):
            folder = self.root / name
            saved = folder.rename(folder.with_name(name + "-v1"))
            folder.symlink_to(saved, target_is_directory=True)
            self.assertIn("符号链接", self.validate(self.fields))
            folder.unlink()
            saved.rename(folder)
        self.groups["mugsun-stack"].pop("hooks")
        self.save_market()
        self.assertIn("hooks", self.validate(self.fields))

    def test_invalid_manifests(self):
        for file in (self.plugin, self.market):
            saved = file.read_bytes()
            for value in ("{", "[]"):
                file.write_text(value)
                self.assertIn(file.name, self.validate(self.fields))
            file.write_bytes(saved)
        self.data["metadata"]["version"] = "v1"
        self.save_market()
        self.assertIn("version", self.validate(self.fields))

    def test_manifest_json_hooks(self):
        self.validate(self.fields, 0)
        for file in (self.plugin, self.market):
            saved = file.read_text(encoding="utf-8")
            for field, error in [('"name":"mugsun-skills"', "重复 JSON 字段 name"),
                                 ('"extra":NaN', "非法 JSON 常量 NaN")]:
                with self.subTest(file=file.name, error=error):
                    file.write_text(saved.replace("{", "{" + field + ",", 1), encoding="utf-8")
                    self.assertEqual(self.validate(self.fields).strip(),
                                     "plugin.json / .claude-plugin/marketplace.json: " + error)
            file.write_text(saved, encoding="utf-8")


class StackCatalogTests(unittest.TestCase):
    def test_ui_116_harness_contract(self):
        ui = ROOT / "skills" / "mugsun-ui"
        raw = (ui / "SKILL.md").read_bytes()
        lines = raw.decode().splitlines()
        self.assertEqual(len(lines), 79)
        self.assertLessEqual(len(raw), 4000)
        self.assertEqual(lines[1], "name: mugsun-ui")
        self.assertIn('  ms_ui_version: "1.1.6"', lines)
        self.assertIn('  addon_version: "1.1.6"', lines)
        self.assertTrue(lines[18].startswith("应用业务流程交"))
        self.assertEqual(lines[19], "Harness v3.0 MCP · 可用 mugsun_inspect_ui_component、mugsun_get_recipe、"
                                    "mugsun_scaffold_feature 与 mugsun_check_file。")
        refs = (ui / "references/packages-and-tokens.md").read_text().splitlines()
        self.assertTrue(refs[6].startswith("核心 ms-ui 1.1.6 提供 137 个组件"))
        v115 = next(i for i, line in enumerate(refs) if line.startswith("- **v1.1.5**"))
        self.assertTrue(refs[v115 + 1].startswith("- **v1.1.6** 10 个 ms-* 包版本统一对齐 1.1.6"))


    def test_stack_descriptions_and_references(self):
        frontmatter = run_path(str(SCRIPT))["frontmatter"]
        limits = {"autopilot": (80, 6000), "boot": (40, 6000), "db": (55, 6000), "cloud": (60, 4200),
                  "core": (25, 6000), "pc": (72, 5000), "ui": (80, 4000),
                  "app": (65, 3600), "uniappx-sdk": (35, 6000), "track": (25, 6000)}
        reference_count = 0
        for name in STACK:
            with self.subTest(skill=name):
                folder = ROOT / "skills" / ("mugsun-" + name)
                raw = (folder / "SKILL.md").read_bytes()
                text = raw.decode("utf-8")
                fields, body = frontmatter(text)
                self.assertEqual(fields["name"], folder.name)
                max_lines, max_bytes = limits[name]
                self.assertLessEqual(len(text.splitlines()), max_lines)
                self.assertLessEqual(len(raw), max_bytes)
                description = fields["description"]
                self.assertTrue(100 <= len(description) <= 155)
                self.assertRegex(description, r"[\u4e00-\u9fff]")
                self.assertRegex(description, r"[a-zA-Z]")
                self.assertLess(description.count("mugsun-"), 3)
                self.assertTrue(fields.get("compatibility"))
                if name == "ui":
                    self.assertNotRegex(description, r"(?i)\bvue\b")
                elif name == "uniappx-sdk":
                    self.assertNotRegex(description, r"(?i)\bnative\b")
                elif name == "core":
                    self.assertIn("Maven -Prelease Javadoc", description)
                    self.assertIn("mugsun-core-tool", description)
                elif name == "pc":
                    for term in ("Vue 3.5", "Element Plus", "Vite", "useCrud", "ArtTable", "v-perm"):
                        self.assertIn(term, description)
                elif name == "db":
                    for term in ("Flyway", "six-dialect V-series", "server T-series DDL"):
                        self.assertIn(term, description)
                refs = list((folder / "references").glob("*.md"))
                reference_count += len(refs)
                for ref in refs:
                    self.assertIn("references/" + ref.name, body)
                for doc in [folder / "SKILL.md", *refs]:
                    content = doc.read_text(encoding="utf-8")
                    self.assertNotIn("mugsun-design", content)
                    self.assertNotIn("../", content)
                    if name == "core":
                        self.assertNotRegex(content, r"(?i)\brelease\b|mugsun-utils")
        self.assertEqual(reference_count, 19)
