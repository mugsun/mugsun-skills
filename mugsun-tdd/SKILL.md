---
name: mugsun-tdd
description: 在 mugsun 各仓库强制执行红-绿-重构 TDD 与完成前新鲜实证纪律（结合严格红-绿-重构纪律与 mugsun 生产同构测试/变异测试门禁）：没有先看到真实失败的红灯测试，不许写实现代码；最后一次改动后必须重跑真实命令才准宣称完成。当用户说「用 TDD」「先写测试再改」「补核心逻辑」「补单测」「别写空转绿灯测试」或由 mugsun-debug / mugsun-patrol 证实根因后转入实现阶段时使用。
---

# mugsun-tdd：红-绿-重构硬纪律

## 触发词

用 TDD、先写测试、红绿重构、先写红测再实现、补核心逻辑、防假绿测试、mugsun-tdd。（未知故障排查先走 `mugsun-debug`，证根因后再转入。）

## 必问参数

动手前核对三项，上下文已明就不多问：

1. **目标仓与行为**：改哪个仓，一句话说清期望行为或已证实缺陷。
2. **预期红灯断言**：现有代码下，新测试应因哪条业务断言失败（非编译错/mock 错）。
3. **是否高危核心路径**：是否触及安全、认证、租户隔离、WS、HTTP 拦截器、加解密或状态机（命中则补定向变异测试）。

## 默认值

- **铁律 1（红灯前置）**：没亲眼跑出因缺陷/缺失行为失败的红灯测试，不许写生产实现；若已先写实现，先删或回退，从红灯重来。
- **铁律 2（完成前新鲜实证）**：最后一次编辑后，必须重跑验证命令并读完整退出码与输出；禁拿改前结果或口头推断交差。
- **铁律 3（默认入口必实测）**：改了构建 Profile、测试脚本、lint 或配置文件（`pom.xml`、`stryker.config.json`、`eslint.config.mjs`），必须直接实跑默认入口命令，禁只跑 `-D`/`--mutate` 特例。
- **铁律 4（对抗式边界 + 同类横扫，禁只测 Happy Path）**：凡涉及异步、手势、表单、列表或解析的测试，必覆盖四类对抗用例——① 异步乱序/过期回包与销毁后完成；② 系统打断与异常（`@touchcancel`、同步抛错、重复连点）；③ 空集合/全禁用项/越界；④ 弱类型与状态陷阱（`0` vs `''`、带 `g` 正则连调、`>2^53`/安全整数、UTF-16 代理对）。修出 1 处系统性缺陷后，必须全仓横扫同类病灶并沉淀 F0 确定性契约测试（先红后绿）。
- **定向工具链**：
  - `mugsun-boot`：`mvnd -B -pl <模块> test -Dtest=<类>`（确认缓存全可加 `-o`，无 `mvnd` 用 `mvn`）；快回归 `mvnd -B -T 1C -Pfast test`；跨模块加 `-am`。
  - `mugsun-pc`：`pnpm exec vitest run <路径>`、真链路冒烟 `pnpm test:smoke`、`pnpm run typecheck`、`pnpm run lint`。
- **生产同构硬约束**：
  - `auth/`、`websocket/`、`tenant/`、`oauth/`、`security/` 测试严禁裸 `new ObjectMapper()` / `JsonMapper.builder()`，必用 `TestJson.prodObjectMapper()` 且过 `ProdJacksonTestGuardTest`；雪花 ID 同时覆盖小 `Long` 与超 $2^{53}$ 大 `Long`。
  - 期望值来自业务契约，禁调用被测生产代码自算期望值。
- **停手重来红旗**：以「改动太小/手工点过/一会儿补测试」跳过红灯；新测试首跑即绿；删弱断言凑绿；mock 被测对象自身；跨容器/数据库/路由/并发问题只用纯 mock 自证而不跑真链路。
- **Harness Engineering 与 Playwright 反脆弱铁律**：
  - **每修一次真实运行态 Bug，必焊一条永久防复发守卫或 Playwright 用例**（AST/契约正则/单根路由页/无障碍 axe/表单布局断言），把经验沉淀进仓库确定性门禁，而非只留在对话里；
  - **跨端契约以真实后端为唯一真值**：禁止按前端想象自编断言（如 `persistKey` 必须匹配后端正则、响应体字段须与 OpenAPI / Java DTO 一致）；
  - **Playwright 抗脆弱规范**：优先 `getByRole` / `getByLabel` / Web-First 自动重试断言，禁止 `waitForTimeout` 硬等；用 API（`request` fixture）造测试数据并复用登录态（`storageState`），严禁用 Mock 冒充全栈 E2E。
- **高危变异与永续守卫**：
  - `mugsun-boot` 5 个核心安全类（`WsTicketService`、`WsHandshakeInterceptor`、`TenantPackageModules`、`JdbcUrlValidator`、`RequestBodyCacheFilter`）在 `-Pmutation` 焊死 100% 变异与测试强度；`mugsun-pc` `error.ts`/`lang.ts` 在 `stryker.config.json` 焊死 `break: 90`（注意 `readFileSync` 正则测试可能与插桩冲突，须实跑核验）。
  - 架构/DB/前端守卫交 CI 自动挡：迁移与分页过 `SqlReservedWordGuardTest`、`SingleBaselineMigrationGuardTest`、`HighVolumeIndexGuardTest`、`PaginatePageSizeGuardTest`（规则见 `mugsun-db`）；多构造器 Bean 过 `SpringComponentConstructorGuardTest`（见 `mugsun-design`）；前端过 `noUnscopedDeep.test.ts`、`btn-permission.test.ts`、`check:dist-eval`、`check:dist-budget`。

## 不适用于

未定位根因的排查（走 `mugsun-debug`）；纯文档/文案/样式微调；需求或契约未定（走 `mugsun-spec`/`mugsun-plan`）。

## 步骤

1. **写最小红灯测试（Red）**：聚焦单一行为或 bug 复现；改无单测旧代码前先补刻画测试；贴近生产序列化、过滤器与错误码。
2. **核验红灯（Verify Red）**：跑定向测试，亲眼看到 FAIL 且死在目标业务断言。
3. **写最小实现（Green）**：只写让当前红灯转绿的最小干净代码。
4. **核验绿灯（Verify Green）**：重跑定向测试与相关 `*GuardTest`，0 失败、0 新增警告。
5. **安全重构（Refactor）**：仅在绿灯下消重复、除根因坏味道（不留 workaround 补丁），每次重构后重跑保持绿灯。
6. **完成前新鲜全链路实证（Fresh Verification）**：
   - 架构、认证鉴权、网关/WebSocket、数据库迁移、容器编排或跨服务调用 → 必须实测**真实容器 + 真实数据库（含空库冷启动）+ 真浏览器（`pnpm test:smoke`）/ 真接口链路**；
   - 登录/鉴权/WS/代理/路由/核心页面 → `mugsun-pc` 跑 `pnpm test:smoke`（0 console/page/HTTP/WS 错误，WS 真进 `OPEN`）；
   - 高危核心类 → 跑定向 PITest / StrykerJS 核查幸存变异体；改配置默认入口 → 实跑默认入口。

## 产出

- 新增/更新测试（附红灯 → 绿灯摘要）与最小干净实现。
- 最后一次编辑后的新鲜实跑命令、退出码与结果摘要（含适用时的 `pnpm test:smoke` 或变异得分）。
