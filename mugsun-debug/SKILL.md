---
name: mugsun-debug
description: 在 mugsun 各仓库执行系统化根因排错（融合系统化排错方法、多层边界观测、逆向根因溯源与 mugsun 全链路核查）：禁止猜着打补丁，必须先稳定复现、逐层取证、单假设验证、连续 2 次失败即停手回退质疑架构假设，找到根因后再转 mugsun-tdd 根治并焊死守卫。当用户说「排查」「为什么报错」「修这个 bug」「又挂了」「连不上」「400/401/500」「白屏」「前端控制台报错」时使用。
---

# mugsun-debug：系统化根因排错

## 触发词

排查、定位原因、为什么报错、为什么挂了、修这个 bug、又失败了、连不上、页面白屏、控制台报错、400、401、403、500、debug、systematic debugging、mugsun-debug。

## 必问参数

先从现有日志、报错和终端输出里收集，缺哪项再问：

1. **现象与入口**：哪条命令、哪个接口或哪个页面触发（尽量精确到 URL、操作步骤或测试类名）。
2. **真实报错证据**：完整错误堆栈、HTTP 状态码与业务返回体（含 HTTP 200 下的 `code/success/msg`）、浏览器 Console / Network / WS 记录。
3. **影响边界**：本地、测试环境还是信创/CI 出现；是否涉及登录、租户、WS、静态资源或数据库迁移。

## 默认值

- **铁律 1（无根因不动生产代码）**：未定位并实证根因前，严禁修改生产代码或打遮盖症状的补丁。
- **铁律 2（2 轮重试刹车与干净回退）**：对同一根因判断修复 2 轮仍未解决，**必须停手**，禁止打第 3 层补丁——先检查 `git diff` 并回退失败实验与临时日志（回退前确认不误删用户原有未提交代码），重新审视底层架构假设。
- **铁律 3（完成前新鲜实证）**：修完后必须针对原始复现入口重跑完整验证并读完输出与退出码，确认问题真实消失且未引入新红灯。
- **mugsun 全链路排错顺序（不要跳过中间层）**：
  1. 前端调用与状态（请求路径是否漏 `/api`、Pinia 状态是否提前清空、路由守卫重定向与竞态、Element Plus 异常态渲染）；
  2. 代理与传输层（Vite proxy / Nginx 转发、WebSocket `Upgrade` 升级与真实 `101/OPEN`、SSE 流式缓冲、静态 chunk 404）；
  3. 后端 Filter / Interceptor 链（`RequestBodyCacheFilter`、`ApiLogFilter`、`XssProtectionFilter`、`TenantGuardInterceptor`、`Sa-Token` 鉴权）；
  4. 序列化与契约层（生产 `SafeNumberModule` 仅把超 $\pm 2^{53}$ 的大 `Long/BigInteger` 转字符串、HTTP 200 业务 `R.fail` 信封、枚举映射、i18n 翻译键）；
  5. 数据与缓存层（MyBatis-Flex `tenant_id` 自动拼接、Flyway 六方言基线/校验和、Redis/JetCache 键值结构）。
- **只看真实输出，不凭记忆猜**：文件行号、接口路径、配置与依赖一律现读源码和真实日志核实。

## 不适用于

- 需求明确的新功能开发（走 `mugsun-plan` / `mugsun-spec` / `mugsun-design` + `mugsun-tdd`）。
- 无故障现象的单纯风格整理。

## 步骤

### 第 1 阶段：稳定复现与多层边界观测（禁止改生产实现）

1. 先用无 mock 方式稳定复现问题：
   - 后端：`mvnd -B -pl <模块> test -Dtest=<类>`（`mugsun-boot-server` 须带 `-am`）或实调本地后端接口；
   - 前端/联调：`pnpm test:smoke`、`pnpm test:patrol` 或无头 Playwright 抓真实 Console / Network（含 HTTP 200 业务 `code`）/ WS 帧；如已接入 `chrome-devtools-mcp`，优先用 `new_page`（可配 `isolatedContext` 隔离登录态）+ `emulate`（桌面 `1440×900` / 移动 `390×844` / 暗黑模式）+ `list_console_messages` / `list_network_requests` / `take_screenshot` 直接多标签取证；
   - 移动端/小程序：微信小程序接入 `weixin-devtools-mcp`（经 `wsEndpoint` 连微信开发者工具自动化端口）后用 `get_current_page` / `get_page_snapshot` / `list_console_messages` / `screenshot` 取证，并核查 `pages.json` / `app.json` 无悬空 `usingComponents` 声明；鸿蒙 DevEco `Emulator` CLI 用 `-uiLayout -i`、`-click`、`-screenshot` 配合 `hdc shell hilog` 采证；Android 主机 GPU 渲染下优先用 `adb emu screenrecord screenshot` 避免 `screencap` 全黑帧。
2. **多层边界观测**：跨越代理/过滤器/异步回调的故障，先在每个组件边界采集一次真实入参与出参（请求 URL、请求头、响应体、状态码、日志堆栈），不要凭直觉跳猜。
3. 查看近期相关提交（`git log -n 5`）和工作区状态，排除环境残留或未构建旧产物（例如未带 `-am` 吃到 `~/.m2` 旧 jar）。

### 第 2 阶段：对照与逆向根因溯源

1. 找一条同仓库正常工作的同类链路做对照，逐层列出每一处真实差异。
2. **逆向溯源（Backward Tracing）**：看到异常值或非法状态时，沿着调用栈一路向上追到最初产生它的源头，而不是在下游报错点加 `if (x == null) return` 掩盖症状。

### 第 3 阶段：单假设验证

1. 写明唯一根因假设：「因为 X（`文件:行号`），导致 Y，进而产生观测到的 Z」。
2. 用最小只读观测或最小失败测试证实假设；推翻即丢弃并换下一个假设，不叠加多个猜测。

### 第 4 阶段：根治、纵深防御与永久守卫

1. 根因证实后转入 `mugsun-tdd`：先写必红回归测试，再在根因处干净修复，必要时在关键边界加纵深防御校验，验证绿灯。
2. 连续 2 轮修复未收敛则按铁律 2 停手，清理实验改动（`git diff` 核对干净），向用户汇报已证实的事实、已排除的假设与架构阻塞点。
3. **沉淀永久防线（必做判断）**：判断同类缺陷能否被机械拦住（架构守卫、ESLint 规则、`golden-smoke` / `menu-patrol` 断言），能拦则顺手焊死并写反证夹具证明新守卫真的会红。

## 产出

- **根因结论**：精确到 `文件:行号` 与完整调用链路（附一手复现证据）。
- **回归测试与修复**：红灯 → 绿灯新鲜验证记录（含退出码与关联冒烟结果）。
- **防复发沉淀**：新增的守卫/规则/测试，或明确说明为何无需新增机械守卫。
