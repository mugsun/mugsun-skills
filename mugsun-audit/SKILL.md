---
name: mugsun-audit
description: 审查 mugsun 各仓库的代码改动，按阻塞 / 建议 / 可选三级给出结论，每条带文件:行号和改法。当用户说「审一下」「code review」「帮我看看这个提交」「能不能合」时使用。
---

# mugsun-audit：代码审查

## 触发词

审查、审一下、code review、review 这个提交、能不能合、看下这个分支。

## 必问参数

1. **审查范围**：仓库、提交区间（`base..head`）或分支名。
2. **改动类型**：普通代码、UI、文档或敏感改动。
3. **CI 状态**：已有运行链接或结论。

## 默认值

- 只读审查：不改代码、不提交、不推送。
- 结论三选一：**可合 / 改后合 / 不可合**，写明审查 SHA。
- 分级与格式（每条带 `文件:行号` + 问题 + 改法）：
  - **阻塞**：正确性/安全缺陷、动已发布迁移、缺实跑验证或命中下述阻塞门禁。
  - **建议**：应修，可放下一提交。
  - **可选**：风格或小优化，作者自决。

## 不适用于

替作者改代码或提交；纯文档/文案/样式/CHANGELOG 改动（CI 绿即可，安全文档除外）；删除或下线功能决策（先问负责人）。

## 步骤

1. 列提交与改动文件，核对 Conventional Commits。
2. 逐文件读 diff，对照所在仓 `AGENTS.md` 核分层、命名、基类、租户、数据权限与迁移规范。
3. 重点门禁核查：
   - **成熟轮子与 2000★ 依赖分水岭**：**万星行业大轮子必用**（安全/加解密/并发底层无理由重造记**阻塞**，非薄胶水自研无 ROI 对比记**建议**）；引入 **`<2000★` 且核心逻辑 `<150` 行的微型单功能库**记**建议**（要求吸收算法精髓内化为零依赖代码 + 属性测试 + PITest 锁死）。
   - **Spring Bean 多构造器与命名冲突**：Spring Bean 存在 `>1` 构造器且主构造器未标 `@Autowired` 直接记**阻塞**（核 `SpringComponentConstructorGuardTest`）；同步查跨模块 Bean 同名碰撞。
   - **跨租户、数据权限与审计清洗**：跨租户仅走最小范围 `TenantContext.ignore/execute`；受控表是否登记并加 `@DataScope`；新接口是否加权限注解且清洗请求体审计字段。
   - **六方言数据库铁律（对照 `mugsun-db` 与 CI 守卫）**：
     - 动已发布迁移哪怕一字节、六方言不同号同义 → **阻塞**；
     - 命中保留字靠引号硬扛（第三方不可变表如 Seata `undo_log` 除外）、Oracle `DEFAULT '' NOT NULL` 或重复 `NOT NULL`、MySQL/SQL Server 改列丢 `NOT NULL`、口令/密文列 `< VARCHAR(255)` → **阻塞**（确认 `SqlReservedWordGuardTest`、`SingleBaselineMigrationGuardTest` 绿灯）；
     - 六方言模块严禁裸调 MyBatis-Flex `.forUpdate()`（SQL Server 不改写直接报语法错），必须经 `RuntimeSql.lockRow()` 走 `WITH (UPDLOCK, ROWLOCK)` → **阻塞**（核 `SqlServerForUpdateGuardTest`）。
   - **事务边界与热路径禁区**：
     - `@Transactional` 或 `TransactionTemplate` 持锁/事务内严禁执行对象存储上传/删除（须走 Claim-Check 事务外 I/O）、Feign/HTTP 远程调用或全键空间 Redis `SCAN` → **阻塞**（核 `NoStorageIoInTransactionGuardTest`）；
     - 反向中文异常 i18n：后端新增中文 `ServiceException` 必须同步补齐英文翻译 → **阻塞**（核 `ServiceExceptionI18nGuardTest`）。
   - **真实容器端到端验收门禁**：改动涉及架构、认证鉴权、网关/WebSocket（含 `Origin` 校验）、数据库迁移、容器镜像/`ENTRYPOINT`（防 exec 吞 `JAVA_OPTS`）或跨服务调用，仅有纯单测/Mock 而缺真容器 + 空库冷启动 + 真浏览器/接口实证 → **阻塞**。
   - **代码注释洁净门禁**：源码注释禁止出现 `@author`/作者署名/邮箱、复述代码逻辑的废话注释、修复史/工单/竞品对比话术 → **建议**（公开仓发版前记**阻塞**）。
   - **状态机并发、中断与边界深审（防只过 Happy Path）**：
     - 异步钩子（`beforeChange`/`beforeClose`/异步校验/上传/懒加载/录像/WebView）缺单调 `seq`/代际锁或 `isDestroyed` 守卫、多步敏感流程（如支付 PIN）未锁定起始快照防中途切态串单 → **阻塞**；
     - 手势组件绑了 `@touchstart`/`@touchmove`/`@touchend` 却漏 `@touchcancel` 复位、复用带 `g`/`y` 标志 `RegExp` 未重置 `lastIndex = 0`、无 `rowKey` 列表勾选以渲染索引作键、调试存储面板未脱敏敏感键 → **阻塞**；
     - 蒸汽模式 `.uvue` 必查：动态 `:style` 严禁产 `undefined`/`null`（恒返 `{}`）、Android 脚本直写 `transform` 禁叠 CSS `transition-property: transform`（防原生析构 SIGSEGV）、`==` 仅限判空不混比数字/字符串键名（防 `0 == ''`）→ **阻塞**；
     - **同类全仓横扫（Sweep All Siblings）**：审出 1 处系统性缺陷（如 `:style` `undefined`、缺 `@touchcancel`、缺 `seq` 锁），必须要求全仓检索同类一并清零并焊成契约测试，拒绝点状补丁 → **建议**（涉及崩溃/安全记**阻塞**）。
   - **`mugsun-pc` 运行态与工程棘轮门禁（生成者 / 独立验收者分离）**：
     - Mock 截图不得冒充全栈验收：涉及接口字段、持久化键（如 `persistKey`/`tableKey` 须对齐后端 `TableColumnController.TABLE_KEY` 正则，严禁冒号）、路由页面（`ComponentLoader` 挂载的路由 SFC 严禁多根 Fragment 丢失 `.art-page-view`）、弹窗脏守卫或暗色/双语样式的改动，必须核验 `pnpm test:ui-check` + 真后端 `smoke`/`interactive`/`bigtech`/`menu-patrol` 实跑全绿 → 缺失记**阻塞**；
     - 前端工程棘轮：`src/views/**` 与 `modules/**` 零硬编码 `#hex`、核心层 `AnyKeyword = 0` 且全仓不破棘轮上限、`check:wild-buttons` / `check:cdc` / `check:module-pruning` / `check:security`（SAST `sast_err=0`）全绿 → 违背记**阻塞**；
     - 严禁绕过 GitHub 分支保护的必需检查（如 `UI self-check`）直接强推 `main` → 记**阻塞**。
   - **`mugsun-app` 与原生 SDK 门禁**：审查 `mugsun-app` 改动须核验 `npm run check:all` 全绿（含蒸汽红线与全量单测）；严禁放行未清理的私有 `manifest.json` `appid` 或真实 `mp-weixin.appid`、绕过 `core/http` 的 `uni.request` 或违背仓内 `mugsun-app-vapor-redlines` 红线的改动；审查 `mugsun-uniappx-sdk` 严禁仅靠 `VIRTUAL_UTS` 假桩自测或 Playground `placeholder preserves Run All` 放水，未实现原生能力须诚实返回 `UNSUPPORTED` 或提供真原生编译/实机验证 → **阻塞**。
4. **UI 改动**：须有四状态截图或实跑（空表单提交、英文、暗色含浮层对比度 `>= 4.5:1`、窄屏 **`354px`** Android DPI 实宽 + 底部手势避让）；移动端改动还须覆盖真机/模拟器「进页 → 交互 → 离页卸载」全生命周期与 `logcat`/`hilog` 零崩溃；只读代码不算通过，缺实证记**阻塞**。
5. **敏感改动双审**：登录与验证码、认证鉴权、租户隔离、密钥与加密、新增依赖、公开 API、CI workflow 与门禁，须安全审查同过才可合。
6. 汇总分级结论。

## 产出

```text
结论：改后合（审查 SHA：abc1234..def5678）

阻塞
- B1 src/xxx/Foo.java:42 跨租户查询未包在 TenantContext.ignore 内。改法：……

建议
- S1 ……

可选
- O1 ……

需要安全审查：是 / 否（原因）
```
