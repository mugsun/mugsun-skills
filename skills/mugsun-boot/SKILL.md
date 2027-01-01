---
name: mugsun-boot
description: Builds mugsun-boot monolith modules with Spring Boot Controller, Service and Mapper layers. 实现单体业务、CRUD、租户隔离与权限校验。不用于微服务、独立迁移或前端。
license: MIT
compatibility: Mugsun Boot checkout with the project JDK and Maven for guard tests.
metadata:
  author: mugsun
  version: "2.0.0"
  group: stack
---

# 单体后端业务开发

读目标仓 AGENTS.md，核对 pom、同域源码和测试。普通业务默认放在 `mugsun-boot-core/src/main/java/com/mugsun/boot/<业务包>/`。GIS、埋点和 AI 跟随现有可选模块。业务模块名中的 core 与独立的 mugsun-core 框架仓分开判断。

## 接手契约

沿用用户已给的范围、规格路径与版本、场景编号、验收指令和授权。先查源码和路由，只追问影响数据归属、授权或兼容性的缺口。
单列假设，未核实的路由不得宣称已上线。已明确直接实施时不重复走计划和规格审批。

- 确认包、表、字段、生命周期与唯一口径。新表默认租户隔离，存量表先核实体、基线和控制器。
- 明确读写范围、可信的租户与归属来源、软删复用、并发冲突处理。
- 明确控制器前缀、方法、权限码、套餐分类、路由 name、菜单路径、分页上限和中英文错误。

## 开发顺序
Harness v3.0 MCP Golden Path · `mugsun_inspect_workspace` → `mugsun_get_recipe` → 按需查 `mugsun_inspect_boot_contracts`、`mugsun_inspect_pc_catalog`、`mugsun_inspect_ui_component` → `mugsun_scaffold_feature` 预览 → `mugsun_check_file` 逐文件复核。

1. 读 [模块模式](references/module-patterns.md)，选择普通、树或主子表模式。先写关键验收场景。
2. 约定表、索引与菜单。SQL 交 mugsun-db，传归属、唯一语义、方言和权限对账。保护已发布历史，先查清单、最高版本和 Java 迁移。只要求草案时不改迁移。
3. 实体继承 BaseEntity，租户表声明 tenantId。Mapper 继承 BaseMapper，Service 用具体类。写前清洗字段并验证可见行。将租户内查重和数据库唯一约束对齐。
4. 启动期注册受控表，查询启用行权限。只读方法单独分流。分页同时限制页码和每页大小。
5. Controller 校验登录及逐接口权限，返回 R。同步登记套餐前缀、英文词条和菜单权限对账。
6. 读 [守卫矩阵](references/guard-tests-checklist.md)，先编译，再跑业务测试和跨模块守卫。区分编译、业务断言、守卫和环境失败，修复后复跑相应范围。

## 分工和验收

- PC 路由与页面交 mugsun-pc，移动端交 mugsun-app，传接口、路由名、菜单和权限。
- 微服务交 mugsun-cloud，公共框架与 starter 交 mugsun-core。标出跨仓依赖和验收顺序。
- 缺少目标技能时，查对应仓 AGENTS.md、样例、清单和守卫。在已授权范围内继续，记录外部待核项。
- 按场景报告文件、权限对账、命令和结果。鉴权或迁移上线前补真实容器、空库与升级库、角色访问及拒绝验证。注解反射不能证明 HTTP 403，模拟 Mapper 不能证明数据库隔离或唯一性。
