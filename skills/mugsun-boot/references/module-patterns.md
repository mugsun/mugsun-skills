# 业务模块模式

## 四层与数据归属

包根 `com.mugsun.boot.<业务包>`，同域组织业务类。

| 位置 | 实现要点 |
| --- | --- |
| entity/WorkOrder | `com.mybatisflex.annotation.Table` 标表，继承 `com.mugsun.core.mybatis.base.BaseEntity` 的 id、createTime、updateTime、isDeleted。租户表声明 String tenantId，行权限增加 Long deptId、createBy。 |
| mapper/WorkOrderMapper | 接口继承 `com.mybatisflex.core.BaseMapper<WorkOrder>`。用 `com.mybatisflex.core.query.QueryWrapper` 构造参数化条件。 |
| service/WorkOrderService | `org.springframework.stereotype.Service` 具体类，构造器注入 Mapper，无 Service/ServiceImpl 接口对。查询返回 `com.mybatisflex.core.paginate.Page` 或实体。 |
| controller/WorkOrderController | Spring MVC 的 RestController、RequestMapping、GetMapping、PostMapping。用 `cn.dev33.satoken.annotation.SaCheckLogin` 和 `cn.dev33.satoken.annotation.SaCheckPermission`。返回 `com.mugsun.core.tool.api.R`，如 R.data(result)。 |

1. 受扫描 Bean 的 `jakarta.annotation.PostConstruct` 调用
   `DataScopeTables.register("biz_work_order", "dept_id", "create_by")`。同表重复登记会覆盖，测试还原静态状态。
2. 外部调用的查询方法加 @DataScope，符合分流条件的另加 @ReadOnly。类内自调用不能启动切面。
   写方法激活 @DataScope，事务内按租户和 id 查可见行，查不到即拒绝。写 SQL 不自动注入行权限。
   保留租户与主键条件，禁止修改归属，核影响行数。允许转移时检查新旧范围。
3. 租户取 `com.mugsun.boot.tenant.TenantContext.current()`。普通租户业务缺少租户或必要操作者上下文时拒绝。
   归属从 DataScopeContext.current() 等可信上下文取。TenantContext.execute 仅用于授权切换，ignore 不用于查重。
4. 无 id 插入前调 sanitizeForInsert()，有 id 更新前调 sanitizeForUpdate()。二者清除不可信公共字段。
   验证 isDeleted 清为 null 用 isNull()，数据库默认值在落库后验证。清洗不能替代校验归属。
   新增回填可信归属，更新排除 tenantId、deptId、createBy，显式确认 Mapper 忽略 null 的行为。
5. 规范化字段后，在写事务内按租户查重。先验更新目标可见性，不能用绕过范围的结果授权写入。

```java
QueryWrapper same = QueryWrapper.create().eq("tenant_id", tenant).eq("order_no", number);
if (id != null) {
    same.ne("id", id);
}
long count = DataScopeContext.without(() -> mapper.selectCountByQuery(same));
if (count > 0) {
    throw new ServiceException("工单编号已存在");
}
```

只在跨部门唯一预查时抑制行过滤，保留租户条件。确认软删后是否复用编号、大小写和空白规则。
SQL 交 mugsun-db 建同口径唯一索引，处理并发冲突，避免把无关约束错误一概翻译成重复编号。
单测通过 `com.mybatisflex.core.query.CPI.getValueArray(query)` 检查参数，并核对排除自身的运算符。
覆盖伪造归属、跨租户与隐藏行、缺失范围、分页边界、权限码、套餐、翻译、异常后的范围恢复。

## 树与主子表

- 树形实体实现仓内 INode，parent_id 根值统一 0，children/hasChildren 用 @Column(ignore = true)。
  校验父行可见、禁止自引用和后代环，存量先查孤儿与环。浅树需搜索时用 TreeUtil.build，大树按父节点懒加载。
  子节点统计用受控 Mapper 查询，避免裸 SQL 绕过租户、逻辑删除和行权限。
- 主子表保存用 @Transactional(rollbackFor = Exception.class)。后端回填外键，逐个校验子 id 归属和可写性。
  按 keepIds 差异更新，新增无 id 项，逻辑删明确移除项。区分省略子集合与传空集合。详情回显子项，删除先子后主。

## 菜单与六方言交付

查完整 path，已有菜单复用 id。核 id、permission 冲突，核真实目录 parent_id 和 component。
禁止从 gen_table.id 派生。新表 C 对齐读权限，F 对齐保存和删除，存量差异记录依据。

| 权限码 | Controller 注解所在方法 | sys_menu 行 |
| --- | --- | --- |
| biz:workorder:list | page、detail | C 工单 |
| biz:workorder:save | save | F 保存，父级为工单 |
| biz:workorder:remove | remove | F 删除，父级为工单 |

完整路径、路由 name、组件、角色和对账表交 mugsun-pc 与 mugsun-db。种子带 id、parent_id、menu_name、
menu_type、permission、sort、create_time、is_deleted，C 再写 path 和 component。按核实的键幂等插入。

| 方言 | sys_menu 插入形式 |
| --- | --- |
| PostgreSQL / 金仓 | ON CONFLICT (id) DO NOTHING |
| MySQL | INSERT IGNORE，核对告警 |
| DM | MERGE INTO … USING (SELECT … FROM DUAL) |
| Oracle | MERGE INTO … USING (SELECT … FROM DUAL)，注意空串 |
| openGauss | INSERT … SELECT … WHERE NOT EXISTS |
| SQL Server | IF NOT EXISTS (…) INSERT |

菜单存在不能证明套餐可用。分别验证已授权、缺权限、无套餐三种请求，检查悬空或遗漏的权限码。
