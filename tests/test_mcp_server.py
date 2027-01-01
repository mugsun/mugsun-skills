"""Exercise the actual newline-delimited MCP transport and tool schemas."""

import json
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "mcp/mugsun-mcp-server.mjs"


def call_tools(case, cwd, calls):
    requests = [
        {"method": "initialize", "id": 1, "params": {
            "protocolVersion": "2024-11-05", "capabilities": {},
            "clientInfo": {"name": "s1", "version": "v1"}}},
        {"method": "notifications/initialized"},
        {"method": "tools/list", "id": 2},
    ]
    for i, (name, args) in enumerate(calls, 3):
        requests.append({"method": "tools/call", "id": i,
                         "params": {"name": "mugsun_" + name, "arguments": args}})
    stdin = "".join(json.dumps({"jsonrpc": "2.0", **request}) + "\n" for request in requests)
    process = subprocess.run(["node", SERVER], cwd=cwd, input=stdin, text=True,
                             capture_output=True, timeout=30)
    case.assertEqual(process.returncode, 0, process.stderr)
    case.assertEqual(process.stderr, "")
    replies = [json.loads(line) for line in process.stdout.splitlines()]
    case.assertEqual([r["id"] for r in replies], list(range(1, len(calls) + 3)))
    for reply in replies:
        case.assertEqual(reply["jsonrpc"], "2.0")
        case.assertNotIn("error", reply)
    init = replies[0]["result"]
    case.assertEqual(init["protocolVersion"], "2024-11-05")
    case.assertIn("tools", init["capabilities"])
    tools = replies[1]["result"]["tools"]
    values = []
    for reply in replies[2:]:
        content, = reply["result"]["content"]
        case.assertEqual(content["type"], "text")
        values.append(json.loads(content["text"]))
    return tools, values


class ServerTests(unittest.TestCase):
    def test_plugin_root_and_symlink_launch_from_other_cwd(self):
        config = json.loads((ROOT / ".mcp.json").read_text())["mcpServers"]["mugsun"]
        self.assertEqual(config["args"], ["${CLAUDE_PLUGIN_ROOT}/mcp/mugsun-mcp-server.mjs"])
        entry = config["args"][0].replace("${CLAUDE_PLUGIN_ROOT}", str(ROOT))
        with tempfile.TemporaryDirectory(dir=ROOT) as work:
            alias = Path(work) / "s1.mjs"
            alias.symlink_to(entry)
            for script in (entry, alias):
                with self.subTest(script=str(script)):
                    result = subprocess.run([config["command"], script], cwd=work, capture_output=True,
                                            input='{"jsonrpc":"2.0","id":1,"method":"ping"}\n',
                                            text=True, timeout=10, check=True)
                    self.assertEqual(json.loads(result.stdout), {"jsonrpc": "2.0", "id": 1, "result": {}})
    def test_all_tools_over_stdio(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            boot, pc, app = (root / ("mugsun-" + name) for name in ("boot", "pc", "app"))
            migration = boot / "mugsun-boot-core/src/main/resources/db/migration/V7__s1.sql"
            migration.parent.mkdir(parents=True)
            migration.write_text("CREATE TABLE s1 (a INT);")
            (boot / "pom.xml").write_text("<project><version>v1</version></project>")
            (pc / "src/api").mkdir(parents=True)
            (pc / "package.json").write_text('{"name":"mugsun-pc","version":"v1"}')
            source = pc / "src/api/s1.ts"
            source.write_text("const s1: any = 1")
            ui = app / "uni_modules/ms-ui"
            ui.mkdir(parents=True)
            (ui / "llms-index.json").write_text('{"components":[{"name":"ms-list"}]}')
            (ui / "registry.json").write_text('{"items":[{"name":"ms-list","module":"ms-ui-list"}]}')
            calls = [
                ("inspect_workspace", {"workspaceRoot": str(root)}),
                ("list_recipes", {}),
                ("get_recipe", {"id": "crud-standard"}),
                ("inspect_boot_contracts", {"bootDir": str(boot)}),
                ("inspect_pc_catalog", {"pcDir": str(pc)}),
                ("inspect_ui_component", {"uiDir": str(app), "query": "ms-list"}),
                ("scaffold_feature", {"name": "purchase-order", "bootDir": str(boot), "dryRun": True}),
                ("check_file", {"filePath": str(source)}),
            ]
            tools, values = call_tools(self, root, calls)
            self.assertCountEqual([t["name"] for t in tools], ["mugsun_" + name for name, _ in calls])
            self.assertTrue(all(t["inputSchema"]["type"] == "object" for t in tools))
            workspace, recipes, recipe, contracts, catalog, component, plan, report = values
            self.assertEqual(len(workspace["repos"]), 3)
            self.assertEqual(len(recipes), 8)
            self.assertEqual(recipe["id"], "crud-standard")
            self.assertEqual(contracts["flyway"]["nextVersion"], 8)
            self.assertEqual(catalog["apiModules"], ["s1.ts"])
            self.assertEqual(component["module"], "ms-ui-list")
            self.assertTrue(plan["dryRun"])
            self.assertEqual(plan["written"], [])
            self.assertEqual(plan["migrationVersion"], 8)
            self.assertEqual(report["violations"][0]["rule"], "no-explicit-any")
