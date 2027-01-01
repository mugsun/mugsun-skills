# 架构与契约

路径均相对 SDK 根目录。数字是本次审计的快照，变更时复算。

## 以注册表选定责任范围

```sh
node -e 'const r=require("./sdk.registry.json"),m=r.modules.find(x=>x.id==="ms-app-badge"); console.log(m?.kind,m?.errorPrefix,m?.profile,m?.playgroundPage,m?.testFile)'
node -e 'console.log(require("./api-surface.lock.json").stats)'
```

- `sdk.registry.json` 是模块清单。当前 schema 1，46 项均为 `implemented`。M0 至 M5 各有 4、10、11、8、9、4 项。
- `uni_modules/` 共 47 个目录。37 个 `uts`，9 个 `uts-vue-component`，另有宿主组件库 `ms-ui`。当前没有以 `uasm` 注册的模块，勿把路线图当作实装清单。
- 对照 `id`、`slug`、`displayName`、`summary`、`milestone`、`kind`、`status`、`errorPrefix`、`errorTag` 和 `profile`。再查 `requiresCustomBase`、`hostPermissions`、`hostQuerySchemes`、可选 `hostAndroidQueries`。
- `playgroundPage` 不含扩展名，页面实际为 `playground/pages/<slug>/index.uvue`。按 `testFile` 查 `tests/<id>.test.mjs`。核对命名 Profile 的真实成员，不假设登记会自动装配。
- 新增 ID 避开脚本常量与 `reservedUiLibraryIds` 的并集。保留名为 `ms-ui`、`ms-kits`、`ms-blur`、`ms-camera`、`ms-chart`、`ms-editor`、`ms-graph`、`ms-markdown`、`ms-svg`、`ms-webview`、`ms-sign-board`。原生视图用 `ms-*-view`。
- 当前 MIT 核心已占用 901–946。商业闭源或强依赖 GMS 的扩展按注册表隔离到 `extensions/`，保留 980–989。不要从空号推断已获得分配。规则见 `docs/ROADMAP.md:30-44,128`。

## 从调用点追到平台实现

| 位置 | 需要确认的行为 |
| --- | --- |
| `uni_modules/<id>/adapter.ts` | 面向业务的类型、Promise、参数校验、能力探测、可注入 runtime 和错误还原。运行时从 `@/uni_modules/<id>` 导入，让 Vite 路由到对应的 UTS 代理。类型用 `import type`，切勿从 `/utssdk` 或其 index 直引运行时。 |
| `utssdk/interface.uts`、`unierror.uts` | 接口、选项、返回值、错误码联合类型、错误映射、`IUniError`、`errSubject` 与公开适配器一致。旧码和消息有兼容性影响。 |
| `utssdk/app-android/index.uts` | 接 Kotlin 与系统能力。区分上下文缺失、权限拒绝、用户取消与系统异常。核对 Manifest、R8、回调归属。 |
| `utssdk/app-ios/index.uts` | 接 Swift。核对主线程、权限、隐私清单、弹窗取消和资源释放。 |
| `utssdk/app-harmony/index.uts` | 接 ArkTS 和有需要的 Builder。核对 Kit、权限和生命周期。HAR 的 `module.json5` 不得声明 `querySchemes`，交给宿主。 |
| `utssdk/web/index.uts`、`utssdk/index.uts` | 分别是 Web 与小程序通用入口。五端均要能解析和编译，按能力提供真实实现或明确降级。每个现有插件都具备以上五个入口。 |

**核验差距**　`check-sdk.mjs:589-604` 对普通 UTS 要求 interface、unierror 和根 index，对组件要求同名 UVue。它没有逐端验证这张表。评审时逐个检查文件、导出和兜底。仅运行三端离线编译也不能证明 Web、MP 可构建。

## 两条可复用的调用链

1. 普通插件看 `ms-app-badge`。沿 `setAppBadgeAsync` → `setAppBadge` → Android `applyBadgeInternal` → `MsAppBadgeHelper` 追踪。先校验并归一参数，成功或失败只结算一次，再调用相应 `complete`。根入口 11–29 行的写操作走 fail 和 complete，探测返回 `supported: false`。
2. 视图看 `ms-blur-view/components/ms-blur-view/ms-blur-view.uvue`。在 APP 分支用自闭合 `<native-view @init="onNativeInit" />`，叠加内容用兄弟节点，非 APP 给出替代布局。用 `e.detail.element` 与独立 `viewId` 绑定，初始化后应用 props，监听更新，按契约派发事件并用 `defineExpose` 暴露方法。
3. Android、iOS、Harmony 分别对照 `bindAndroidView`、`bindIOSView`、`bindHarmonyWrappedBuilder`。Blur 的 UTS 入口引用 `.ets`，Builder 内相对导入省略扩展名。参考 `tests/ms-blur-view.test.mjs:201-237`。按组件实际状态区分挂载、就绪和播放成功。
4. `onBeforeUnmount` 中停止监听、释放资源。销毁可重入且幂等，旧异步回调不能写回新实例。验证两个实例互不干扰、销毁中途失败、权限变化与延迟回调。参见 `tests/ms-native-contract.test.mjs:25-82,107-135`。

## 错误与诚实降级

- 前缀用唯一三位数字字符串，标签符合 `^MS_[A-Z0-9_]+$`。339 个锁定码均为六位、全局唯一且匹配模块前缀。桥解析 6–7 位，快照只提取 9 开头的 6–7 位数字。静态门禁核对前缀、标签唯一性，不能替代逐码比对。
- 新脚手架默认前缀乘 1000 后加 601 表示无效参数，加 605 表示不支持。既有映射逐插件读取。例如角标 914601 才是不支持，914603 是无效计数，914605 是权限或上下文问题。Blur 用 946605 和 `UNSUPPORTED_PLATFORM`，Health 的缺失能力为 942604 和 `UNSUPPORTED`。详见各自 `unierror.uts` 与 `tests/phase4-s08-fixes.test.mjs:1124-1167`。
- 缺能力时探测返回 false，操作走契约规定的 fail、拒绝或 `ok: false`，保留真实 `rawCode` 和 `isUnsupported`。只有约定使用 `UNSUPPORTED` 的分支才写该值。区分暂不可用、取消、权限、未就绪、无数据。不得虚构进度、文件、记录或成功事件。
- 共享封装字段为 `ok/errCode/rawCode/errMsg/data`。按 `[MS_TAG:数字|rawCode] 消息` 传递，缺原始码省去竖线。用 `msFormatEnvelopeError` 与 `msFormatErrorTagPrefix` 避免重复前缀，保留 `~1~` 编码协议与历史字面百分号。
- TS 侧用 `parseMsSdkError`、`toMsSdkError` 或已有插件专用解析器。共享解析对有效结构化字段逐项优先，再从消息补齐。自诊按精确码、显式标志、消息语义、尾码判定，参见 `docs/ERROR-CODES.md:22-32`。检查往返用例 `tests/phase3-r10.test.mjs:25-54`。

## 生成物及变更顺序

| 源 | 产物 | 操作 |
| --- | --- | --- |
| `shared/sdk-bridge/bridge-error.ts` | 每个已实现插件的 `_ms_error.ts` | 只改共享源，运行 `npm run sync:shared` |
| `shared/sdk-bridge/uts-envelope.uts` | `utssdk/libs/_ms_envelope.uts` | 同步后执行 `npm run sync:shared:check`，核对源路径、SHA-256 和正文 |
| 注册表、适配器、同名组件、错误表 | `api-surface.lock.json` 与 `docs/API-INDEX.md` | 先查差异，确认兼容性与迁移说明，再用 `node scripts/api-snapshot.mjs --update` 成对生成，复查后跑 `--check` |
| `profiles/*.json` 与宿主配置 | 独立输出目录的配置、页面、插件及锁 | 先预演，再生成。不要把临时宿主或签名资料提交回源树 |

新增模块另查 `tests/api-snapshot.test.mjs:100-111` 中的总数断言。同步插件 README、版本、`changelog.md` 和根 `CHANGELOG.md`。如影响错误语义，单独核验错误手册。快照命令不会替你更新 README、错误手册或 QA 记录。

返回 [验证门禁](verification-gates.md) 选取命令和验收证据。
