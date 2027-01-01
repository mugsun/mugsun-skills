"""Exercise the actual newline-delimited MCP transport and tool schemas."""

import json
import re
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
    def test_documented_roster_matches_marketplace_and_live_tools(self):
        tools, _ = call_tools(self, ROOT, [])
        self.assertEqual(len(tools), 10)
        self.assertEqual(len({tool["name"] for tool in tools}), len(tools))
        skills = {p.parent.name for p in (ROOT / "skills").glob("mugsun-*/SKILL.md")}
        self.assertEqual(len(skills), 20)
        manifest = json.loads((ROOT / ".claude-plugin/marketplace.json").read_text(encoding="utf-8"))
        groups = {plugin["name"]: [Path(path).name for path in plugin["skills"]]
                  for plugin in manifest["plugins"]}
        self.assertEqual({name: len(group) for name, group in groups.items()},
                         {"mugsun-stack": 10, "mugsun-engineering": 10})
        self.assertCountEqual(groups["mugsun-stack"] + groups["mugsun-engineering"], skills)
        self.assertIn("mugsun-autopilot", groups["mugsun-stack"])
        for name in ("AGENTS.md", "llms.txt", "README.md", "README_EN.md"):
            with self.subTest(doc=name):
                doc = (ROOT / name).read_text(encoding="utf-8")
                self.assertRegex(doc, rf"\b{len(skills)} (?:套 )?(?:Agent )?[Ss]kills\b")
                self.assertRegex(doc, rf"\b{len(tools)} (?:local |个 )?MCP (?:tools|工具)")
                self.assertIn("mugsun-autopilot", doc)
                self.assertIn("mugsun_ux_audit_playbook", doc)
                if name.startswith("README"):
                    links = re.findall(r"^\| \[(mugsun-[a-z-]+)\]\(\./skills/\1/SKILL\.md\)", doc, re.M)
                    self.assertCountEqual(links, skills)

    def test_autopilot_workflow_uses_registered_tools(self):
        tools, _ = call_tools(self, ROOT, [])
        skill = (ROOT / "skills/mugsun-autopilot/SKILL.md").read_text(encoding="utf-8")
        self.assertIn("Zero-Jargon Rule", skill)
        self.assertEqual(re.findall(r"^## (\d+)\.", skill, re.M), list("123456"))
        self.assertEqual(set(re.findall(r"\bmugsun_\w+", skill)), {tool["name"] for tool in tools})
        self.assertIn("--interactive", skill)
        self.assertIn("npm run verify:native", skill)

    def test_ux_audit_defaults_and_schema_over_stdio(self):
        tools, (audit,) = call_tools(self, ROOT, [("ux_audit_playbook", {})])
        self.assertEqual(len(tools), 10)
        schema = next(t["inputSchema"] for t in tools if t["name"] == "mugsun_ux_audit_playbook")
        self.assertEqual(schema["required"], [])
        self.assertFalse(schema["additionalProperties"])
        fields = schema["properties"]
        self.assertEqual(set(fields), {"workspaceRoot", "target", "routes", "viewports"})
        self.assertEqual(fields["target"]["enum"], ["all", "pc", "app"])
        self.assertEqual(fields["target"]["default"], "all")
        self.assertTrue(fields["routes"]["items"]["pattern"])
        self.assertFalse(fields["viewports"]["items"]["additionalProperties"])
        self.assertCountEqual(fields["viewports"]["items"]["required"], ["width", "height"])
        self.assertEqual(audit["workspaceRoot"], str(ROOT))
        self.assertEqual(set(audit["realUserWalkthrough"]), {"pc", "app"})
        self.assertEqual(len(audit["nativeFeelRubric"]), 12)
        self.assertEqual(audit["pixelGeometryThresholds"]["minTapTargetPx"], {"desktop": 36, "mobile": 44})
        self.assertCountEqual(
            audit["captureMatrix"],
            [dict(target=t, width=w, height=h, locale=lang, theme=mode)
             for t, w, h in [("pc", 1440, 900), ("app", 390, 844), ("app", 354, 760)]
             for lang in ("zh", "en") for mode in ("light", "dark")])

    def test_ux_audit_custom_screen_and_routes_over_stdio(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            app = Path(tmp, "mugsun-app")
            app.mkdir()
            routes = ["/pages/s1", "/pages/s2"]
            _, (plan,) = call_tools(self, app, [("ux_audit_playbook", {
                "target": "app", "routes": routes, "viewports": [{"width": 400, "height": 800}]
            })])
            self.assertEqual(plan["routes"], {"app": routes})
            self.assertEqual(list(plan["realUserWalkthrough"]), ["app"])
            self.assertEqual(len(plan["captureMatrix"]), 4)
            for case in plan["captureMatrix"]:
                self.assertEqual((case["width"], case["height"], case["target"]), (400, 800, "app"))
            command, = plan["commands"]
            self.assertEqual(command["cwd"], str(app))
            self.assertEqual(command["command"], "npm run verify:native")
            self.assertEqual(command["commandLine"], "npm run verify:native")
            self.assertEqual(command["args"], [])

    def test_pc_audit_interactive_command_over_stdio(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            pc = Path(tmp, "mugsun-pc")
            pc.mkdir()
            routes = ["/system/purchase-order", "/auth/login", "/auth", "/authz/s1", "/s1/s2", "/s1-s2"]
            _, (audit,) = call_tools(self, pc, [("ux_audit_playbook", {"target": "pc", "routes": routes})])
            self.assertEqual(len(audit["commands"]), len(routes))
            outputs = set()
            for route, command in zip(routes, audit["commands"]):
                self.assertEqual(command["cwd"], str(pc))
                args = command["args"]
                self.assertEqual(args.count("--out"), 1)
                path = args[args.index("--out") + 1]
                self.assertRegex(path, r"^test-results/visual/[a-z0-9-]+$")
                self.assertNotIn(path, outputs)
                outputs.add(path)
                if route == "/system/purchase-order":
                    self.assertEqual(path, "test-results/visual/system-purchase-order")
                login = "" if route.startswith("/auth/") else " --login"
                self.assertEqual(command["commandLine"],
                                 f"pnpm run verify:visual --route {route} --base-url http://127.0.0.1:3006"
                                 f"{login} --out {path} --interactive")
                self.assertEqual(" ".join([command["command"], *command["args"]]), command["commandLine"])

    def test_ux_audit_invalid_arguments_over_stdio(self):
        bad = [{"execute": True}, {"target": "boot"}, {"workspaceRoot": 1}, {"routes": ["//s1"]},
               {"workspaceRoot": "s1/../s2"}, {"workspaceRoot": "..\\s1"}, {"routes": [["/s1"]]},
               {"routes": ["/s1", "/../s2"]}, {"routes": ["/%2E%2E/s2"]}, {"routes": ["/s1\\..\\s2"]},
               {"viewports": [{"width": 1, "height": 2}, {"height": 2, "width": 1}]},
               {"routes": ["/s1?x"]}, {"viewports": [{"width": 1, "height": 1, "extra": True}]},
               {"viewports": [{"width": 1, "height": 0}]}, {"viewports": ["390x844"]}]
        requests = [json.dumps({"jsonrpc": "2.0", "method": "tools/call", "id": i, "params": {
            "name": "mugsun_ux_audit_playbook", "arguments": args}}) for i, args in enumerate(bad)]
        result = subprocess.run(["node", SERVER], input="\n".join(requests) + "\n", cwd=ROOT,
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stderr, "")
        replies = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([(r["id"], r["error"]["code"]) for r in replies],
                         [(i, -32602) for i in range(len(bad))])

    def test_hbuilderx_web_preview_and_custom_dev_precedence_over_stdio(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            root = Path(tmp).resolve()
            boot, pc, app = (root / ("mugsun-" + key) for key in ("boot", "pc", "app"))
            (boot / "mugsun-boot-server").mkdir(parents=True)
            (boot / "pom.xml").write_text("<project/>")
            (boot / "mugsun-boot-server/pom.xml").write_text("<project/>")
            pc.mkdir()
            (pc / "package.json").write_text('{"scripts":{"dev":"s1"}}')
            app.mkdir()

            def plan():
                _, (run,) = call_tools(self, root, [("boot_playbook", {"ports": {"app": 15173}})])
                self.assertTrue(run["ready"], run["blockers"])
                return run

            package = app / "package.json"
            package.write_text('{"scripts":{"verify:native":"s1"}}')
            run = plan()
            publish, preview = run["steps"][-2:]
            self.assertIn("cli publish --platform h5", publish["command"])
            self.assertIn("cli launch web", publish["interactiveAlternative"])
            self.assertIn("unpackage/dist/build/web", preview["command"])
            self.assertIn("15173", preview["command"])
            self.assertEqual(preview["health"]["endpoint"], "http://127.0.0.1:15173/")
            self.assertEqual(run["stop"][0]["requiresHandle"], "APP_PGID")
            native, = run["visualChecks"]
            self.assertEqual((native["cwd"], native["command"]), (str(app), "npm run verify:native"))
            package.unlink()
            (app / "pages.json").write_text("{}")
            (app / "manifest.json").write_text("{}")
            self.assertEqual(plan()["steps"][-2:], [publish, preview])
            package.write_text('{"scripts":{"dev:h5":"s1","dev":"s2","verify:native":"s3"}}')
            custom = plan()
            self.assertIn("run dev:h5", custom["steps"][-1]["command"])
            self.assertNotIn("app-publish", [s["id"] for s in custom["steps"]])

    def test_only_selected_checkout_is_planned_even_with_siblings(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            boot, pc, app = dirs = [root / ("mugsun-" + key) for key in ("boot", "pc", "app")]
            (boot / "mugsun-boot-server").mkdir(parents=True)
            (boot / "pom.xml").write_text("<project/>")
            (boot / "mugsun-boot-server/pom.xml").write_text("<project/>")
            for directory in (pc, app):
                directory.mkdir()
                (directory / "package.json").write_text('{"scripts":{"dev":"s1"}}')
            calls = [("boot_playbook", {"workspaceRoot": str(d)}) for d in dirs]
            _, plans = call_tools(self, root, calls)
            for directory, plan in zip(dirs, plans):
                with self.subTest(checkout=directory.name):
                    self.assertFalse(plan["ready"])
                    self.assertEqual(plan["missing"], [d.name for d in dirs if d != directory])
                    self.assertTrue(plan["blockers"])
                    self.assertTrue(plan["steps"])
                    for step in plan["steps"] + plan["stop"] + plan["smokeChecks"]:
                        self.assertEqual(step["cwd"], str(directory))
                        self.assertTrue(step["command"])
            pc.rename(root / "absent")
            _, (partial,) = call_tools(self, root, [("boot_playbook", {})])
            self.assertEqual(partial["missing"], ["mugsun-pc"])
            self.assertFalse(partial["ready"])
            self.assertFalse(partial["visualChecks"])

    def test_custom_ports_and_optional_commands_over_stdio(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            boot, pc = root / "mugsun-boot", root / "mugsun-pc"
            (boot / "scripts").mkdir(parents=True)
            (boot / "scripts/ai-stack-status.sh").write_text("exit 1")
            (pc / "scripts").mkdir(parents=True)
            (pc / "scripts/ai-visual-verify.mjs").write_text("throw Error()")
            (pc / "package.json").write_text('{"scripts":{"dev":"s1","verify:visual":"s2"}}')
            tools, (custom, default) = call_tools(self, root, [
                ("boot_playbook", {"ports": {"boot": 18080, "pc": 13006}, "route": "/system/s1"}),
                ("boot_playbook", {}),
            ])
            schema = next(t for t in tools if t["name"] == "mugsun_boot_playbook")["inputSchema"]
            route = schema["properties"]["route"]
            self.assertNotIn("route", schema["required"])
            self.assertEqual(route["type"], "string")
            self.assertEqual(route["default"], "/system/purchase-order")
            self.assertRegex("/system/s1", route["pattern"])
            self.assertNotRegex("/../s1", route["pattern"])
            ports = schema["properties"]["ports"]
            self.assertFalse(ports["additionalProperties"])
            self.assertEqual(set(ports["properties"]), {"boot", "pc", "app", "postgres", "redis"})
            self.assertEqual(custom["ports"]["boot"], 18080)
            self.assertEqual(custom["ports"]["app"], 5173)
            self.assertEqual(default["ports"]["boot"], 8080)
            probe = next(s for s in custom["prerequisites"] if s["id"] == "preflight")
            self.assertEqual(probe["cwd"], str(boot))
            self.assertIn("scripts/ai-stack-status.sh --json", probe["command"])
            self.assertIn("--port 13006", next(s for s in custom["steps"] if s["id"] == "pc")["command"])
            self.assertEqual(custom["visualChecks"][0]["command"],
                             "pnpm run verify:visual --route /system/s1 --base-url http://127.0.0.1:13006 --login")
            self.assertEqual(default["visualChecks"][0]["command"],
                             "pnpm run verify:visual --route /system/purchase-order --base-url http://127.0.0.1:3006 --login")

    def test_visual_route_rejection_and_legacy_fallback_over_stdio(self):
        with tempfile.TemporaryDirectory() as tmp:
            pc = Path(tmp).resolve() / "mugsun-pc"
            pc.mkdir()
            (pc / "package.json").write_text(json.dumps({
                "scripts": {"dev": "s1", "verify:visual": "s2", "test:ui-check": "s3"}
            }))
            routes = ["s1", "//s1", "/a/../b", "/%2e%2e", "/a?b", "/a#b", "/a b", "/a\n", "/a\x00", "/a;b"]
            requests = [json.dumps({
                "jsonrpc": "2.0", "id": i, "method": "tools/call",
                "params": {"name": "mugsun_boot_playbook", "arguments": {"route": route}},
            }) for i, route in enumerate(routes, 1)]
            result = subprocess.run(["node", SERVER], input="\n".join(requests) + "\n", cwd=pc,
                                    text=True, capture_output=True, check=True, timeout=10)
            replies = [json.loads(line) for line in result.stdout.splitlines()]
            self.assertEqual([(r["id"], r["error"]["code"]) for r in replies],
                             [(i, -32602) for i in range(1, len(routes) + 1)])
            _, (legacy,) = call_tools(self, pc, [
                ("boot_playbook", {"route": "/system/s1", "ports": {"pc": 13006}})
            ])
            self.assertEqual(legacy["visualChecks"][0]["command"], "pnpm run test:ui-check")

    def test_every_recipe_carries_the_complete_visual_contract_over_stdio(self):
        _, (summaries,) = call_tools(self, ROOT, [("list_recipes", {})])
        self.assertEqual(len({r["id"] for r in summaries}), 8)
        calls = [("get_recipe", {"id": r["id"]}) for r in summaries]
        _, recipes = call_tools(self, ROOT, calls)
        for recipe in recipes:
            with self.subTest(recipe=recipe["id"]):
                craft, visual = recipe["uiCraft"], recipe["visualVerify"]
                self.assertEqual(set(craft["states"]), {"default", "loading", "empty", "error", "darkNarrow"})
                self.assertTrue(all(v.strip() for v in craft["states"].values()))
                for field in ("hierarchy", "target", "theme", "interaction", "layoutBlocks", "tokens"):
                    self.assertTrue(craft[field])
                self.assertEqual(craft["tokens"], recipe["designTokenConstraints"]["tokens"])
                self.assertEqual(visual["widths"], [390, 354])
                self.assertTrue(visual["appliesTo"])
                self.assertTrue(all(step.strip() for step in visual["loop"]))
                self.assertGreaterEqual(len(visual["loop"]), 4)
                mobile = "mobile" in recipe["fileMap"]
                target = "mugsun-app" if mobile else "mugsun-pc"
                self.assertTrue(all(c["cwd"] == target for c in visual["commands"]))
                expected = ("node uni_modules/ms-ui/scripts/ms-ui-doctor.mjs . --strict" if mobile else
                            "pnpm run verify:visual --route /system/purchase-order --base-url http://127.0.0.1:3006 --login")
                self.assertIn(expected, [c["command"] for c in visual["commands"]])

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
            (boot / "mugsun-boot-server").mkdir()
            (boot / "mugsun-boot-server/pom.xml").write_text("<project/>")
            (pc / "src/api").mkdir(parents=True)
            (pc / "package.json").write_text('{"name":"mugsun-pc","version":"v1","scripts":{"dev":"s1"}}')
            source = pc / "src/api/s1.ts"
            source.write_text("const s1: any = 1")
            ui = app / "uni_modules/ms-ui"
            ui.mkdir(parents=True)
            (app / "package.json").write_text('{"scripts":{"dev:h5":"s2"}}')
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
                ("boot_playbook", {"workspaceRoot": str(root)}),
                ("ux_audit_playbook", {"workspaceRoot": str(root)}),
            ]
            tools, values = call_tools(self, root, calls)
            self.assertCountEqual([t["name"] for t in tools], ["mugsun_" + name for name, _ in calls])
            self.assertTrue(all(t["inputSchema"]["type"] == "object" for t in tools))
            workspace, recipes, recipe, contracts, catalog, component, plan, report, run, audit = values
            self.assertEqual([(c["cwd"], c["command"]) for c in audit["commands"]],
                             [(str(pc), "pnpm run verify:visual"), (str(app), "npm run verify:native")])
            self.assertTrue(run["ready"])
            services = [step for step in run["steps"] if "health" in step]
            self.assertEqual([s["id"] for s in services], ["postgres", "redis", "boot", "pc", "app"])
            self.assertEqual([s["id"] for s in run["stop"]], [s["id"] for s in reversed(services)])
            self.assertIn("8080", services[2]["health"]["command"])
            self.assertIn("3006", services[3]["health"]["command"])
            self.assertIn("dev:h5", services[4]["command"])
            self.assertEqual(len(recipe["uiCraft"]["states"]), 5)
            self.assertIn("pnpm run test:ui-check", [c["command"] for c in recipe["visualVerify"]["commands"]])
            self.assertEqual(plan["guidance"]["uiCraft"], recipe["uiCraft"])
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
