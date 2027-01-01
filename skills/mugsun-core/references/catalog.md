# 发布后的脚手架联动

只在用户需要脚手架可选项且目标 BOM 与 Starter 已发布到 Maven Central 后，才检查或调整 `mugsun-start/catalog/catalog.json`。本地 reactor 通过或 install 成功不能证明公开可用。未发布时记录待办，保持目录不变。

1. 将 catalog/catalog.json 作为唯一真源（SSOT）。核对 catalogVersion、platform.mugsunCoreVersion、springBootVersion、javaVersion、jacksonVersion。查看 projectTypes 的 supportsStarters，区分 starter-service 和整个平台裁剪。
2. 在 starterCategories、starters 中核对 id、artifactId、category、scope、default、defaultDisabled 与 requiresWeb、requiresDatabase、requiresRedis、requiresNacos。默认勾选和运行时启用分别验收。核对 infraServices[].requiresStarters。
3. server、web、cli 共用目录。API 字段或错误码变化同步 docs/api-contract.md 与 web/src/api/mockCatalog.json。完整仓检查元数据、生成 POM 和独立项目 mvn test，快照环境标注未验证项。
4. server/src/main/resources/app-skills.txt 是移动端技能清单。保留其原有用途。生成模板、ZIP 与 CLI 开发按 Start 仓规则执行。
