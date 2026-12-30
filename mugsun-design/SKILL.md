---
name: mugsun-design
description: 为 mugsun-boot 设计新的业务模块（实体、Mapper、Service、Controller、Flyway 迁移、租户与数据权限、PC 页面）。当用户说「新建模块」「加一张业务表」「设计一个 CRUD」「mugsun 里怎么建表」时使用。
---

# mugsun-design：新模块设计

## 触发词

新建模块、新增业务表、设计 CRUD、加一个管理页面、mugsun 建表、new module、add entity。

## 必问参数

动手前确认，缺哪项问哪项：

1. **模块与表名**：包名（`com.mugsun.boot.<模块>`）与表名前缀。
2. **租户隔离**：新建表默认带 `tenant_id`；存量替换须先核存量实体、基线与 Controller 注释留痕（文件:行），全局表反例如 `sys_param`，不得无依据加列或改唯一键口径。
3. **行级数据权限**：需要时加部门与本人归属列（`dept_id`、`create_by`）。
4. **字段与唯一口径**：字段名、类型、必填、唯一键范围（租户内或全局）。
5. **权限码与前端入口**：`<模块>:<资源>:<动作>` 及 PC 管理台挂载菜单。

## 默认值

- **实体与返回**：继承 `com.mugsun.core.mybatis.base.BaseEntity`（`id`/`createTime`/`updateTime`/`isDeleted`），不重复声明；接口统一返回 `R<T>`；默认不开数据权限；只读查询分流统一使用 `mugsun-core` `1.1.0` 的 `com.mugsun.core.datasource.@ReadOnly`（由 `ReadOnlyAnnotationGuardTest` 守卫）。
- **数据库迁移**：六方言同号迁移与保留字/Oracle 空串/列宽 `>= 255` 等铁律统一遵循 `mugsun-db`（由 `SqlReservedWordGuardTest`、`SingleBaselineMigrationGuardTest` 等 CI 守卫兜底）。
- **成熟轮子与 2000★ 依赖分水岭**：
  - **万星行业大轮子必用**（Spring Cloud Alibaba、OpenFeign、Sentinel、Seata、Resilience4j、Spring Security、BouncyCastle、Bucket4j、Caffeine、Micrometer 等）；仅当成熟库确有契约缺口且 ROI 明确为高时，在其上写最小薄胶水层，并在设计说明注明「备选对比 + 缺口与 ROI 依据」。
  - **`<2000★` 且核心逻辑 `<150` 行的微型单功能库**：吸收算法精髓内化为零依赖代码 + 属性测试 + PITest 锁死，不再为几十行代码背外部依赖。
- **Spring Bean 多构造器守卫**：带 Spring 构造型注解且存在 `>1` 个构造器的 Bean，主注入构造器必须标 `@Autowired`（由 `SpringComponentConstructorGuardTest` / `SpringComponentConstructorAllModulesGuardTest` 守卫，防容器 `BeanInstantiationException`）。
- **真实容器端到端验收铁律**：单测/切片无法替代真环境启动；凡涉及架构、认证鉴权、网关/WebSocket、数据库迁移、容器编排或跨服务调用，必须实测真实容器 + 真实数据库（含空库冷启动）+ 真实浏览器（`pnpm test:smoke`）/ 真实接口链路通过，才算完成。

## 不适用于

修改已发布 Flyway 迁移；`mugsun-core` starter 开发；埋点 SDK/移动端组件库设计。

## 步骤

1. **建表迁移**：按 `mugsun-db` 产出主库六方言同号迁移（含唯一索引与租户列）。
2. **实体（`<模块>/entity`）**：`@Table("<表名>")` + `extends BaseEntity`。
   - 树表：`implements INode<实体>`，父列统一 `parent_id`、根值 `0`（禁 `null`/0 混用）；`children`/`hasChildren` 标 `@Column(ignore = true)`；保存防自引用及挂子孙成环。
   - 树形态二选一写入设计说明：千级内浅树需搜索→全量 `TreeUtil.build`；大树深层→懒加载 `/tree` 回填 `hasChildren`（ElTable lazy）。`/tree` 分组禁裸 SQL `Db.selectListBySql`（会绕租户/逻辑删），走 Mapper `QueryWrapper` 或显式带租户的参数化分组。
3. **Mapper（`<模块>/mapper`）**：继承 MyBatis-Flex `BaseMapper<实体>`。
4. **Service（`<模块>/service`）**：insert/update 前调 `sanitizeForInsert()` / `sanitizeForUpdate()`；多构造器主入口必标 `@Autowired`。
   - 主子表：`@Transactional(rollbackFor = Exception.class)`；保存用 `keepIds` 差异级联（带 id 更新、无 id 新增、缺席逻辑删，禁全删全插），更新前验子行归属当前主表；子表外键由后端回填不进前端控件；`detail` 回显带子表集合；级联删除先删子行再删主行。
5. **Controller 与菜单落库（`<模块>/controller`）**：接口标 `@SaCheckPermission("<权限码>")` 返回 `R<T>`，同步随六方言迁移产出 `sys_menu` 种子 SQL（C 菜单 + F 按钮）：
   - 先按全路径 `path` 查存量菜单，有则复用 `id` 仅补按钮行；新申请号段先跑 `id`/`permission` 冲突查询，存量替换禁借 `gen_table.id` 派生。
   - `path` 写全路径且 `component` 与 PC 路由一致；非根菜单挂真实目录 `parent_id`。
   - 权限对账随设计说明交付（权限码—注解—菜单行三列对照）：C 行与读口注解一致（新表 `:list`，存量例外留痕）；F 行仅发 `:save`/`:remove`，禁悬空码与漏码。
   - 六方言幂等插入：PG `ON CONFLICT (id) DO NOTHING`；MySQL `INSERT IGNORE`；DM/Oracle `MERGE INTO ... USING DUAL`；openGauss `INSERT ... SELECT ... WHERE NOT EXISTS`；SQL Server `IF NOT EXISTS (...) INSERT`。目标角色登录实测菜单可达且无码返回 403。
6. **租户与数据权限**：跨租户仅用最小范围 `TenantContext.ignore(...)` / `execute(租户, ...)`，异步靠 `TenantTaskDecorator`；需行级权限时启动期 `DataScopeTables.register(表, 部门列, 本人列)` + 查询加 `@DataScope`。
7. **前端页面**：按 PC 现有目录与 API 封装新增，四状态（空表单提交、英文、暗色、390px 宽）均可用。
8. **测试与实链路验收**：单测覆盖租户隔离、无码 403、唯一约束（树表先清存量孤儿/环再实测防环与展开）；命中架构/鉴权/WS/迁移/编排/跨服务改动补跑真容器 + 空库冷启动 + `pnpm test:smoke`。

## 产出

- 设计说明：表/索引/租户/数据权限口径、权限三列对账、树选型与基础设施轮子依据（如涉及）。
- 六方言迁移、实体、Mapper、Service、Controller、测试、必要的前端页面与真容器 E2E 摘要。
- 发版待办：新迁移追加进已发布清单。
