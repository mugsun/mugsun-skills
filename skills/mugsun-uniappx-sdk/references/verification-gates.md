# 验证门禁与故障定位

命令在 SDK 根运行。先确认 Node ≥22.15.0（`package.json:8-21`）和 Python 3。普通 Node 测试使用内置模块，部分宿主与工具链用例还要 Git、Bash 或本机编译器。工作区内检查优先使用只读模式。

## 快速复现和全量核验

```sh
node scripts/sync-shared.mjs --check --plugin ms-app-badge
node scripts/check-sdk.mjs --plugin ms-app-badge
node --test tests/ms-app-badge.test.mjs tests/ms-blur-view.test.mjs
npm run check:all
node scripts/api-snapshot.mjs --check
node scripts/doctor.mjs --self-check
node scripts/benchmark-sdk.mjs --check
```

`check:all` 依次执行 `sync:shared:check`、`check:sdk`、`check:changelog`、`test:unit`，首个非零即停止。单测为 `node --test tests/*.test.mjs`。快照通过单测被间接调用，CI 另行显式执行快照、doctor 和体积检查（`.github/workflows/ci.yml:37-55`）。需要完整诊断时分别运行并记录每项退出码。

## 新增方法的最小验证闭环

在改动前核实旧快照和目标测试。下列命令以角标插件为例。

```sh
node scripts/api-snapshot.mjs --check
node --test tests/ms-app-badge.test.mjs
```

1. 先写两类测试，确认缺少方法时失败。静态测试从磁盘读取接口与五个入口，按方法边界定位唯一导出，避开注释和旁边旧方法里的同名错误码。检查原生能力分支、失败后返回、两条回调路径。Web 和 MP 未支持时必须排除成功分支。
2. 动态测试走真实 adapter。让虚拟模块只转发给受测逻辑，记录 success、fail、complete 的顺序、次数和对象身份。覆盖原生支持与不支持，给 Web 和 MP 注入乐观探测值也应拒绝。验证 914601、UNSUPPORTED、isUnsupported 为真及 isPermissionDenied 为假。其他插件按各自错误表取值。
3. 同步五端与接口，先运行目标测试，再执行 `node scripts/api-snapshot.mjs --check` 和 `npm run test:unit`。有意新增导出时核对 ADDED export 的插件、名称和签名。全量中的真实锁断言也应失败，排查任何其他失败。需要隔离诊断时才使用下面的单项过滤命令，报告中明确排除项。

```sh
node --test --test-skip-pattern='^api-snapshot --check passes on real repository with valid lock and docs$' tests/*.test.mjs
```

4. 快照脚本接受 `--update`，误用 `--write` 会退出 2。批准变更后生成两份产物，核对模块、组件、导出、错误码计数与目标签名。回到本页开头全量无过滤运行。若只改内部逻辑，预期快照不变。
5. 在可丢弃副本中反证。单改 Web 方法体为错误码 914605，目标测试必须失败，快照可能仍通过。恢复后单改 unierror.uts 的消息，快照应报模块摘要变化，方法测试可能仍通过。两项同时出现时两道检查都应失败。不得在故障状态下刷新锁。

对纯 JS 兼容的 UTS 分支，可提取实际方法体注入探测与错误构造器进行行为测试。此类测试不能验证 UTS 转译、平台 ABI 或真机可用性。原生分支另跑工具链与设备验收。

## 命令契约

以下脚本位于 `scripts/`。列出的八个入口均接受 `-h` 或 `--help`。Node 脚本用 `node`，Python 用 `python3`。方括号表示可选项，参数示意不可照抄为 shell 重定向。

| 入口与参数 | 结果、例外和写入范围 |
| --- | --- |
| `sync-shared.mjs [--check] [--plugin ID] [--root DIR]` | 默认写入两个带哈希头的副本。优先选有目录的 implemented 模块，仅无注册表时扫描除 ms-ui 外的 ms-*。检查漂移退出 1，零匹配或参数错误退出 2。见 18–42、84–133、139–190 行。 |
| `check-sdk.mjs [--phase0] [--plugin ID] [--root DIR]` | 失败 1，异常 2。`--phase0` 容忍未初始化目录并跳过 implemented 目录缺失检查，已有源码仍检查。指定插件保留全局注册表、配置、HAR 和导入扫描，跳过全量缺目录、向量与敏感扫描，未匹配会报错。见 874–971、1237–1273 行。 |
| `api-snapshot.mjs (--check 或 --update) [--root DIR]` | 必须选模式。两者同时传会优先写入，禁止混用。缺锁或漂移 1，参数、解析、schema 或统计异常 2。见 429–508、523–620、702–773 行。 |
| `new-plugin.mjs ID [--root DIR] [--dry-run]` | 先在注册表登记。即使预演，也拒绝 UI 保留名、未登记或已有目录。失败 1。实际写入前确认页面和测试路径未被占用，脚本没有事务回滚。见 67–107、158–277 行。 |
| `profile.mjs use NAME [--plugins ID,ID] [--out DIR] [--root DIR] [--dry-run]` | 可用 `npm run profile:use -- NAME`。列表覆盖 Profile 成员，也可临时指定未建 Profile 的名字。失败 1。显式选择独立空输出目录。见 34–123、687–769 行。 |
| `ci-native-compile.mjs [--all 或 --plugins ID,ID] [--concurrency N] [--root DIR] [--real-glue 或 --no-real-glue]` | 默认并发 2，启用真胶水。未给列表时取存在的 implemented 模块。显式列表优先且能为未知 ID 合成条目，先核对注册表。编译失败 1，异常 2，信号中断 130/143。见 127–193、817–895 行。 |
| `check-changelog.py [--base SHA 或 SHA] [FILE]` | 默认全量检查根 CHANGELOG。指定基准后结构仍查整份，样式只查 base 到 HEAD 新增行。全零基准回退 HEAD~1 或 Git 空树。文件缺失或格式错误 1。见 24–106、108–188 行。 |
| `doctor.mjs [HOST] [--env] [--fix] [--json] [--self-check]` | 缺省诊断当前目录。自检优先，仅传环境选项时只查工具。正常 0，诊断失败 1，参数或运行异常 2。无 `--root`。详见下节。 |

### 新增与生成

- `npm run new:plugin -- ID --dry-run` 后再决定是否去掉预演参数。生成包元数据、短 README、插件日志、适配器、接口、错误表、五端探测、原生配置、iOS 隐私清单、自测页和测试。组件另有同名 UVue，uasm 另有配置。仅在脚本存在且状态为 implemented 时自动同步共享源。
- 骨架返回 `supported: false`，页面含固定 PASS，测试只断言包字段。补全平台实现、失败分支、Profile、路由、R8 证据、声明和文档。核对 `tests/api-snapshot.test.mjs:100-111` 的固定计数。脚手架成功不代表可发布。
- 快照按 ID 扫描全部注册项，记录模块元数据、基座声明、适配器签名与再导出、组件 props/emits 的名称与形状、expose、错误码与消息。校验 schema 1、统计、差异和整体摘要。它不会解析全部 UTS 行为，也不会在 `--check` 时比较索引正文。确认接口变化后才用 `--update`，复核两份生成物和下游兼容性。索引正文可在隔离副本重新生成并与原文件比较。
- `benchmark-sdk.mjs --check` 仅查体积预算，除 `ms-gm-crypto` 的 600 KiB 预算外，不允许其他插件带原生二进制。单独检查不会重测吞吐，`--write` 会写基准报告。见 351–395、447–449 行。

## check-sdk.mjs 逐项排查

| 范围 | 规则与常见失败 |
| --- | --- |
| 19–38、295–383、911–969 | 严格 JSON，modules 数组，ID 不缺失，不占 UI 保留名，ID、slug、三位前缀、MS_ 标签唯一。kind 仅允许 uts、uts-vue-component、uasm。全量核对 implemented 目录。另行比较磁盘、注册表、包类型与测试路径，检查器不会证明两边完全相等。 |
| 521–604 | 包 id 等于目录名，MIT，声明 HBuilderX 与 uni-app-x 最低版本。禁用 uts-api。dcloudext.vapor 为 √，declaration 的 ads、data、permissions 均非空。插件 changelog.md 首个非空行严格为 `## 版本号`。按种类检查 UTS 入口或组件路径。 |
| 606–675、436–477 | Android 标准基座禁 Manifest 和非空 Maven 依赖。iOS 标准基座禁 frameworks 键、非空 dependencies、UTS.entitlements 和 Frameworks 内 xcframework。Android Manifest 中 provider、service、receiver、activity 均需显式 keep。标准基座仍可能需要生产权限声明。 |
| 386–434、676–717 | GmSSL 禁 validArchitectures，核对 Info.plist、设备 arm64 与模拟器 arm64/x86_64 两切片，各有二进制、头、modulemap、隐私清单，Tracking=false，访问类别为空，总体 ≤600 KiB。应用更新的 FileProvider 只允许 ms_updates 缓存子目录且至少一项。 |
| 720–777、879–909 | manifest、pages、profiles 与 config.json 严格无注释。签名敏感字段留空。Harmony HAR 禁 querySchemes。uni_modules 与 playground 的运行时导入走包根。 |
| 479–519、779–820 | 共享副本全内容及头部一致。若黄金向量存在，检查 SM4-GCM 格式、12 字节 IV、16 字节标签、非空规则，至少 8 组有效、17 组无效、4 组加密和 12 组无效密文，含空串及中文。这里验证结构，勿输出向量。 |
| 40–122、822–872 | 禁证书、私钥和签名材料，扫描本机路径、私钥头、JSON5/Gradle 签名值及禁止引用的商业标识。文本扫描有扩展名、忽略目录和 2 MiB 限制，不能替代人工检查与授权审查。 |
| 973–1028、1097–1135 | Swift 使用 UserDefaults、文件时间、系统启动时间、磁盘空间时核对 PrivacyInfo 类别。PHPicker 需 delegate 和 presentationControllerDidDismiss，文档选择器需 documentPickerWasCancelled。 |
| 1030–1095、1137–1192 | 有 Kotlin 的插件中，检查 Kotlin/UTS 的 registerReceiver 导出标志、PendingIntent 可变性标志和 startActivityForResult 回流到 onAppActivityResult。前两项扫描后续 500 字符。要求 supportsAndroidR8 为 true 和真实包名的 `-keep class 包名.**`。 |
| 1194–1235 | 插件 README 至少 25 行，覆盖平台或支持、权限或基座、示例或使用、错误码。内容还应给出真实降级条件。 |

根日志按 Keep a Changelog 设置 H1、至少一个版本区，正式版本带日期，分类标题从脚本白名单选。非链接行 ≤80 字符，子项目缩进为两空格的倍数。插件日志独立校验。

## 宿主、环境与原生编译

**doctor**　`--self-check` 核对注册表、implemented 插件的包、adapter、unierror、共享错误桥、按平台要求的隐私与 ProGuard、R8 声明、非空 Profile 的成员及重复项、根 manifest 与 Harmony 配置。宿主模式另报未知插件、硬性定制基座与生产补配置、Android 最低 23 和权限、iOS 最低 15.0 和 scheme、Harmony 权限及 scheme、UTS 代理风险。可选权限警告单独看。`--fix` 仅在宿主模式写 `ms-doctor-patch.json` 建议文件，需审阅后合并。见 370–419、518–654、656–925、979–1045 行。

`--env` 检查 Node 主版本、HBuilderX、DevEco、Xcode、Android SDK/adb 与 10 GiB 空间。多项缺失仅警告，退出 0 不能证明工具链齐备。Node 最低小版本仍以 package.json 为准。仓库 README:91–100 给出 HX 5.38+、Android 23+、iOS 15+、Harmony NEXT API 14+ 的目标。

**Profile**　使用 `node scripts/profile.mjs use std-base --out "$OUT_DIR" --dry-run`，事先设置独立且可丢弃的非空路径。默认输出依赖 T7 挂载，预演也检查挂载与至少 10 GiB 可用空间。实际装配会清空目标中的 uni_modules、playground/harness、playground/pages 与 playground/vectors 子目录。禁止把源仓或已有业务宿主用作输出目录。

- 空列表、未知插件、缺少额外页面目录会报错，缺插件目录可能只警告。核对实际装入数。预检取最高 minSdk 和 deploymentTarget，检查 Maven、Pod、FileProvider authority、plist 值、Harmony when 与 reason 资源冲突，重复 entitlement 键会警告。
- 装配复制 ms-ui、选中插件与 Playground。生成 active-profile.ts、pages.json、manifest.json、Harmony 模块及权限资源、Android queries、.sdk-profile.lock.json。核对 XML 合并、权限去重、iOS 白名单、Harmony INTERNET 及后台模式。见 `profile.mjs:179-415,592-685,687-924`。

**编译**　用准备好的 macOS 工具链运行 `node scripts/ci-native-compile.mjs --all --concurrency 2 --real-glue`。聚焦时用 `--plugins ms-blur-view` 替换 `--all`。确认 HX 的 UTS、Vue SFC、Kotlin、JDK、Android SDK 与 Gradle 缓存、Xcode 两套 SDK、Vapor 模拟器框架、DevEco SDK 与 tsc。临时目录优先 MUGSUN_NATIVE_TMP_DIR、MS_CI_TMP_DIR，再选 T7 或系统临时区，分配失败可回退。

- SFC 解析与模板编译覆盖选中页面、组件和额外页面。DOM2 下解析已有 UTS 文件，不含 Web 入口。核对日志有实际的 toKotlin + kotlinc、toSwift + Swift WMO、compileArkTSExtApi + ArkTS 检查。无文件可能显示 skipped，部分条件缺失会退到伴生文件。`--no-real-glue` 仅供定位，仍会加载 HX 的 SFC/UTS 模块。
- ArkTS 检查对象字面量类型、回调形参及生成或伴生 ETS 的 any/unknown。DevEco tsc 使用 strict 和 noImplicitAny，声明式 Builder 需另用 hvigor 验证。信号、缓冲区溢出、启动异常、项目 TS 错误、无法解释的非零退出均失败。仅允许指定 SDK 路径下 .d.ets 的 TS1128、TS1146、TS1434 纯诊断。见 `ci-native-compile.mjs:264-316,366-399,401-589,591-815`。
- `.github/workflows/ci.yml:57-148` 的原生作业对 PR、手动和 v 标签启用。PR 双侧识别改名，公共桥、编译器脚本、注册表、无法归属的页面触发全量，目标原生文件或可归属页选插件，无命中可跳过。手动与标签全量。核查前置工具检查及 scope，勿只看工作流颜色。

## 防止误判通过

1. 参照 `tests/ms-app-badge.test.mjs:39-82,84-129`。用 node:test、strict assert、registerHooks 把包根映射为 VIRTUAL_UTS，仅替换原生边界，按 module-typescript 动态导入真实 adapter。保留其他解析链，独立重置状态。检查无效参数未转发、错误码和 rawCode、成功或失败与 complete 各一次。
2. 参照 `tests/ms-blur-view.test.mjs:162-337`，把元数据、生成副本、APP 分支、原生引擎静态断言与可执行的适配器测试分开。覆盖不支持、重复销毁、异常安全探测和多实例。补充 `tests/harmony-real-native-contracts.test.mjs` 和 `tests/ms-native-contract.test.mjs` 的真实路径约束，防止伪照片、假进度、占位预览或虚构健康记录。
3. `playground/harness/runner.ts:164-190,371-415,691-703` 中 SKIP_SIM 计入 completed，ALL_PASS 仍可能含跳过。批量导航成功只证明页面打开。核对逐例结果、平台、机型、系统、基座、提交、证据与崩溃数。
4. `qa-ledger.json` 的 PASS、PASS_WITH_SKIP_SIM、STUB_PASS、PENDING_CUSTOM_BASE 分开报告。只有新实测才更新对应记录。离线编译、模拟器、真机、Web 和 MP 构建各自交付证据。缺工具时明确列出未验证项。
