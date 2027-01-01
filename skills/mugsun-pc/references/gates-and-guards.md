# 自动门禁与修复表

路径相对仓库根目录，行号用于定位。以当前分支源码为准。先确认扫描范围，再检查失败断言与退出码。

## 编译、ESLint 与 Stylelint

| 文件或命令 | 检查条件 | 修复办法 |
| --- | --- | --- |
| `package.json:11–43`、`pnpm run typecheck` | `prepare:dts` 后 `vue-tsc --noEmit`。插槽的 `DefaultRow` 缺少业务属性时会触发 TS2345。 | 先生成自动导入声明。按实际插槽类型收窄或映射字段，使用契约类型，避免强转业务行。 |
| `eslint.config.mjs:17–41,145–165` | 缺 `.auto-import.json` 会直接失败。JS recommended、typescript-eslint recommended、Vue flat/essential，末尾 Prettier recommended。忽略依赖、构建产物、public、编辑器、变异缓存、报告目录、`src/assets/**`、`src/utils/console.ts`、`scripts/ci/fixtures/**`。 | `pnpm run prepare:dts` 后执行 `pnpm run lint`。定向 `pnpm exec eslint` 时列出 API、页面和测试。修未用变量、未定义标识符、SFC 语义和格式。 |
| `eslint.config.mjs:43–76`、`.prettierrc` | `quotes` single、`semi` never、`no-var`、`no-unexpected-multiline`，`no-multiple-empty-lines` max 1 为 warn。`vue/multi-word-component-names` 关闭。`vue/no-v-html` 为 error。最后的 Prettier 配置关闭冲突的风格规则。 | 采用 Prettier 的 100 列、2 空格、单引号、无尾逗号与分号、Vue script/style 缩进、严格 HTML 空白。仅格式化改动文件。优先插值渲染文本。 |
| `eslint.config.mjs:78–94` | `@typescript-eslint/no-explicit-any` 一般关闭，在 `src/utils/` 的 `csv.ts`、`http/{traceId,retry,fieldErrors}.ts`、`sys/{tab-sync,version-check}.ts`、`ui/confirmDanger.ts`、`file/validateFile.ts`、`intl.ts` 强制 error。 | 全仓还受 C4 类型总量约束。使用泛型、`unknown` 和窄化。 |
| `eslint.config.mjs:95–144` | `src` 和 `modules` 下 js/ts/tsx/vue 的 `no-restricted-syntax`。拦截 `MemberExpression[property.name='randomUUID']`，另有 6 个路径选择器。 | 从 `@/utils/http/traceId` 导入 `newTraceId`。GET、POST、fetch、WS 的后端路径都带 `/api/`。不要通过拼接绕开检查。 |
| `.stylelintrc.cjs:1–21` | standard、recommended-scss、recommended-vue/scss、html/vue、recess-order。Vue/HTML 用 postcss-html，CSS/SCSS 用 postcss-scss。`order/properties-order` 检查属性顺序。 | 对改动文件运行 `pnpm exec stylelint "src/views/system/param/**/*.vue"`。确认后限定范围 `--fix`。示例顺序为 margin、padding-left、font-size、border-left。 |
| `.stylelintrc.cjs:22–82` | `import-notation` string。`selector-pseudo-class-no-unknown` 放行 global/export/deep。`property-no-unknown` 无例外。`at-rule-no-unknown` 和 `scss/at-rule-no-unknown` 放行 apply/use/mixin/include/extend/each/if/else/for/while/reference。 | 关闭的项是 `selector-class-pattern`、`custom-property-pattern`、`keyframes-name-pattern`、`no-descending-specificity`、`no-empty-source`、`property-no-vendor-prefix`。`:deep`、HEX 还要看下方 Vitest。 |
| `package.json:50–76`、`.husky/pre-commit` | `lint-staged --no-stash`。JS/TS 与 Vue 运行 ESLint 修复，Vue 和样式运行 Stylelint 修复，按扩展名运行 Prettier。 | 保留 `--no-stash`，检查变动范围后重跑受影响的检查。 |

ESLint 路径选择器的共同匹配条件如下。对三个位置均检查字符串字面量和模板的首个 TemplateElement.value.raw。

```text
/^\x2f(auth|system|app|ws)\x2f/
Property[key.name='url'] > Literal
CallExpression[callee.property.name=/^(get|post|put|delete|patch|request)$/] > Literal:first-child
CallExpression[callee.name='fetch'] > Literal:first-child
模板变体把 Literal 换成 TemplateLiteral 并追加 > TemplateElement:first-child
```

## 按钮的三套独立检查

| 路径与范围 | 判据 | 修复办法 |
| --- | --- | --- |
| `scripts/gate/check-wild-buttons-ast.mjs:19–64,173–284` | `src/views` 与 `modules` 下 .vue 模板遍历子节点、分支、嵌套插槽。`ElButton`、`el-button`、`ArtButtonTable`、`art-button-table` 全计数，包含无 click 的提交按钮。 | 设置有效 `data-gate-action`。表格按钮也识别 `type`、`gateAction`、`gate-action` 及绑定形态。普通 `type="primary"` 不表示动作。 |
| 同脚本 `:105–171` | 两个 SFC script 块和 .ts 中扫描带 `onClick` 的 `h(ElButton, {…})` / `h(ArtButtonTable, {…})`，平衡对象括号。回看最多 220 字符，截取最近分支的 `hasPerm` 字面量。 | 渲染对象写 `'data-gate-action': 'edit'` 等静态值。表格类型 add→create、edit→edit、delete→delete、view/more→query。把 `hasPerm` 放在对应分支旁。 |
| 同脚本 `:27–64,235–269` | `ACTION_MISLABEL_TAMPER` 拒绝未知动作、动态分支中的非法字面量、破坏性权限的动态或非 delete 标签、带权限的 shell。提取模板 `v-perm` 或 `v-auth` 的首个带引号值。 | 允许 create、edit、delete、query、toggle、export、import、submit、special。破坏动作必须静态 `data-gate-action="delete"`，包括重置、解绑等匹配权限。仅无业务权限的外壳动作使用 `data-gate-ignore="shell"`。 |
| 同脚本 `:310–392` | `pnpm run check:wild-buttons` 需要至少 500 个样本、wild 与 mislabels 均为 0、负例自检成功。负例含 3 个模板按钮、2 处错标、1 个模板和 1 个 TS 野生按钮。 | 补真实语义。通过 `--out` 输出逐文件诊断，检查两个数组。 |
| `tests/unit/system/btn-permission-scan.test.ts:13–24,63–135` | `src/views` 的 vue/ts/tsx。模板只检查 ElButton/el-button 的首个事件表达式，按单词识别危险动作。 | 同节点写 `v-perm` 或 `v-if/v-show` 内 `hasPerm(`。`v-auth`、`hasAuth`、父级控制、仅加 action 都无法满足该断言。 |
| 同测试 `:95–134` | `h(ElButton)` 的 `onClick` 前向 400 字符匹配，调用前 120 字符内查 `hasPerm(`。已保护样本须 >20。未保护条目须精确在 EXEMPT，且豁免必须仍命中、理由非空。 | 业务写操作补真实后端权限。纯本地操作确需豁免时按 `文件:表达式` 说明依据，清除过期条目。 |
| `tests/unit/style/ui-consistency.test.ts:37–99` | `src/views`、`modules` 的 .vue。操作列内 link/text 按钮必须有图标。非 link/text 且字面量 `data-gate-action="create"` 的 ElButton 也要有图标。新增主按钮需要同时满足动作与图标检查。 | 加前置 `ArtSvgIcon`、`ElIcon`、`el-icon` 或 `:icon=` / `icon=`，选择已收录的语义图标。 |

```js
// check-wild-buttons-ast.mjs
/:(remove|delete|reset|kick|unlock|clear|clean|cancel|revoke|purge|drop|terminate|force|rollback|ban|disable|stop|reject|withdraw|unbind)\b/i
/h\(\s*(ElButton|ArtButtonTable)\s*,\s*\{/g
/['"]data-gate-action['"]\s*:\s*['"]([a-z-]+)['"]/
/hasPerm\(\s*['"]([^'"]+)['"]\s*\)/g
// btn-permission-scan.test.ts 先拆词再转小写
/[A-Za-z][a-z0-9]*/g
// remove delete del export import create add edit splice
/h\(\s*ElButton\b[\s\S]{0,400}?onClick:\s*\(\)\s*=>\s*([\w.]+(?:\([^)]*\))?)/g
// ui-consistency.test.ts
/<ElTableColumn([^>]*(?:operation|Operation|colOp|colAction|actions|操作)[^>]*)>([\s\S]*?)<\/ElTableColumn>/g
/<ElButton\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/ElButton\s*>/g
```

## Vitest · 样式与公共组件

| 路径 | 检查条件 | 修复办法 |
| --- | --- | --- |
| `tests/unit/style/noUnscopedDeep.test.ts:23–99` | `src`、`modules` 的非 scoped 块，直接相对 `@use/@import` 目标（含 .css、.scss、下划线 partial）禁止 `/:deep\s*\(/`。含 `/@reference\b/` 的 .css 或任意 SFC style 同禁。 | 隔离在无 Tailwind reference 的 scoped 块。Teleport 到 body 的内容使用组件 class/变量或带业务前缀的普通全局选择器。 |
| `tests/unit/style/ui-consistency.test.ts:101–179` | `src/assets/styles/core/el-ui.scss` 须保留标签、字典、状态、HTTP 方法、开关与行操作防省略裁切，固定列渐变、条纹变量，去除旧重阴影。 | 保留 overflow hidden + text-overflow clip。帮助入口经顶栏与 openHelp，AI Teleport 至 art-header-ai-slot，关闭恢复焦点。移除旧右缘悬浮入口。 |
| 同测试 `:140–179` | `globalIndex` 使用 `cleanColumnProps` 与 `__globalIndex__`。列合并需保持选择、序号、左右固定连续性，已有窄列不得低于工厂宽度。 | `mergePersistedColumns` 对宽度取已保存值与工厂下限的较大值。 |
| 同测试 `:181–239` | `ArtEmptyState` 须占满网格列、flex 剩余空间、宽 100% 和 border-box。卡片、抽屉、表格空态居中。工作台列表、图表、更新日志等高，租户徽标与通知标题保留。 | 复用内置空态。禁止 `</ElTable>` 后再放同级 `ArtEmptyState`，除 v-else。保留 console 和 ChangelogCard 的布局基线。 |
| 同测试 `:241–311` | ArtPageContent 两处 `route.path` 建键，同路径切 query 时前后守卫跳过进度条和滚顶。`src/assets/styles/index.scss` 引入 core/resource-card.scss，冻结工具栏、网格、卡片各区、空态和主题文字，无 deep。 | 保留 `.art-card-page`、`.art-page-toolbar`、`.art-card-grid`、`.art-resource-card` 家族。侧边和水平菜单都接 `resolveMenuIcon`、`shouldUseActiveIconBadge`，侧栏保留实心徽章。 |
| 同测试 `:313–364` | `vite.config.ts` 用 lightningcss 压缩，目标含 chrome100、safari15.4，保留 PostCSS 转换。`app.scss` 引入 `compat-fallback.scss` 的 color-mix 降级。独立禁止下列七色。 | 色板规则覆盖 `src/{config,views,components,hooks}`、`src/assets/styles/core/app.scss`、`modules` 的 vue/ts/tsx/js/jsx/css/scss。使用主题 token。 |
| 同测试 `:366–392` | 菜单方案缺失/null 保留配置入口。登录有至少两个原生 submit 和 offset 56，注册协议链接在 checkbox 外，个人中心按角色查列表，全局搜索防竞态。 | 保留 `filterMenusByScheme`、`ROLE_LIST_ROLES` 与 `suggestSeq` 契约。 |

```js
/@(?:use|import)\s+['"](\.[^'"]+)['"]/g
/<\/ElTable>\s*<ArtEmptyState(?![^>]*\bv-else\b)/
/#(?:7c3aed|6366f1|4f46e5|db2777|a855f7|ec4899|ff3860)\b/gi
```

## Vitest · 交互、安全和工程约束

| 路径 | 检查条件 | 修复办法 |
| --- | --- | --- |
| `tests/unit/security/uiCraftGuards.test.ts:51–72` | `src`、`modules` 下 ElDialog/el-dialog 需显式 close-on-click-modal 或 closeOnClickModal，除 `art-global-search/index.vue` 外拒绝 kebab 属性字面 true。 | 明写 `:close-on-click-modal="false"`，处理取消与未保存变更。 |
| 同测试 `:74–94` | 禁止 reset 后重复请求、replace 硬编码数字 pageSize。 | 重置仅调用 `resetSearchParams()`。查询保留当前大小，`replaceSearchParams` 后取数一次。 |
| 同测试 `:96–170` | 非 await 的 confirm/prompt 链有 then 就要 catch。await 调用须在 try 块或紧接 catch，检测器只向后看约 80 字符。 | 捕获取消与关闭，处理业务失败，避免 unhandledrejection。 |
| 同测试 `:172–190` | `src/views/auth/` 外 ElInput/el-input 的 password 或 show-password 必须显式声明 autocomplete。 | 依据用途选 `new-password` 等恰当属性。 |
| `tests/unit/security/frontendGuards.test.ts:8–52` | ArtButtonTable 和 ArtIconButton 必须为原生 button、type=button，前者还检查 data-gate-action。art-text-scroll 与 theme-svg 须保留 DOMPurify。AI、Track 运行时开关按后端标志判定。 | 保留 `vite:preloadError` 和 sessionStorage 防刷新循环，系统用户页单删和批删均用 `refreshRemove()`。测试标题含 GIS，函数断言集中在 AI 与 Track。 |
| 同测试 `:53–83` | `src`、`modules` 的 ts/tsx/js/mjs/cjs/vue/scss/css 注释扫描作者与邮箱签名。 | 删除署名和个人联系信息。 |
| `tests/unit/security/c4EngineeringMoatGuards.test.ts:10–139` | 解析 `src`、`modules` 的 .ts 和 Vue 两种脚本块。核心每文件 AnyKeyword 为零，全仓 ≤1，四个核心目录均需样本，SFC 解析错误直接失败。 | 使用类型推断、泛型或守卫。不能消耗剩余额度给新业务增加 any。 |
| 同测试 `:141–197` | 一次性凭证容器和每个 code 以及复制降级 textarea 插入前都需 `rr-block` 与 `data-track-mask`，复制后移除。仅 GET 或指定 POST 复用在途请求。 | POST 唯一例外为 `src/api/system-manage.ts` 的 `fetchFlowTaskBatchActions` 对 `/api/system/flow/task/batch-actions` 显式 `sharePending: true`。保持 `src/utils/http/index.ts` 精确分支。 |
| 同测试 `:199–228` | `src/views`、`modules` 下 vue/ts/scss/css 扫完整 3、4、6、8 位 HEX。锚点等按下列规则排除。另锁定 chartColors、workbenchUtils、oneTimePassword 和三个抽屉。 | 全文检查包含注释和 CSS fallback。替换成主题变量。独立路径见下方。 |
| 同测试 `:230–242` | `src/views`、`modules` 的 .vue/.ts 中匹配到的单引号 persistKey 和 logListOptions 首参要满足 TABLE_KEY。 | 选择唯一短键如 `sys-param`。缺键不会触发该断言。运行时 `src/hooks/core/useTableColumnPersist.ts:125–137` 同样校验 tableKey。 |
| 同测试 `:244–278` | 路由视图去掉注释及空白文本后恰好一个根节点。候选为 `src/views` 和 `modules/<name>/views`，再按路径和后缀排除。全仓 src 与 modules 两棵树的 SFC 去尾空白后必须 <1000 行。 | 用真实根容器包住页面和对话框。排除式也匹配顶层 modules 路径，实际覆盖较窄。所有路由页均保持单根，拆分过长 SFC。 |
| `tests/unit/security/social-flow.test.ts:7–41` | 回调仅同标签页、匹配来源及 state、10 分钟内可用一次，失败清记录，无 state 不留记录。 | 复用已有社交登录流程，不改会话语义。 |

```js
// uiCraftGuards
/<(?:ElDialog|el-dialog)\b([^>]*)>/gs
/:?close-on-click-modal="true"/
/resetSearchParams\s*\(\s*\)[^}]*?(?:fetchData|getData|refreshData)\s*\(/
/replaceSearchParams\s*\(\s*\{[^}]*pageSize\s*:\s*\d+/
/ElMessageBox\.(?:confirm|prompt)\s*\(/
/\bawait\s+ElMessageBox\.(?:confirm|prompt)\s*\(/
/^\s*(?:\.then\s*\([^)]*\))?\s*\.catch\s*\(/
/<(?:ElInput|el-input)\b([^>]*)>/gs
/type="password"/
/\b:?show-password\b/
/\bautocomplete=/
// frontendGuards
/@author\b|@email\b|(?:^|\s)(?:author|e-?mail|作者|邮箱)\s*[:：]\s*\S+@\S+/i
// C4 核心路径、颜色、颜色上下文例外、持久化、路由排除
/^(?:src\/(?:api|hooks|utils|store)\/.+|modules\/[^/]+\/api)\.ts$/
/(?<![\w./-])#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})(?![\w-]|\s*\{)/gi
/(?:\b(?:url|querySelector(?:All)?)\s*\(|\b(?:href|hash|url)\s*[:=]|\bto=)\s*['"`]*$/i
/\b(?:persistKey\s*:\s*|logListOptions\(\s*)'([^']+)'/g
/^[A-Za-z][A-Za-z0-9_-]{0,127}$/
/(?:^|\/)(?:components|modules|shared|drawer)\//
/(?:Drawer|Dialog|Panel|Card|Fields|Tags|Page|Layout|Nav|Pane|Hud)\.vue$/
```

C4 另检 `src/config/modules/chartColors.ts`、`src/views/dashboard/console/workbenchUtils.ts`、`src/utils/security/oneTimePassword.ts`、`src/views/system/user/modules/EffectivePermissionDrawer.vue`、`src/views/system/log/shared/TraceTimelineDrawer.vue` 和 `modules/track/views/shared/CohortUsersDrawer.vue`。

## Vitest · 语言包和初始化

| 路径 | 检查条件 | 修复办法 |
| --- | --- | --- |
| `tests/unit/locales/parity.test.ts:7–86` | 三个独立断言检查同名对象形状、双向字符串叶键集合和同键去重排序的命名插值集合。遍历对象时排除数组。单侧新增叶键即会失败。 | `src/locales/langs/zh.json`、`en.json` 同步补键和占位符。 |
| `tests/unit/locales/en-no-cjk.test.ts:5–19` | 英文所有字符串值禁下列字符区间。 | 用英文与半角标点，检查嵌套值。 |
| `tests/unit/locales/ux-copy-hygiene.test.ts:7–42` | 中文禁下列七组口语表达。 | 改为“连接失败”“配置”“该”“创建”“点击”等明确表述，说明错误和下一步。 |
| `tests/unit/locales/messages-compile.test.ts:23–78` | 两种语言的所有消息经 vue-i18n 翻译不抛错、不告警，另测邮箱符号、JSON 花括号、竖线和双 at 的字面显示。 | 按 vue-i18n 字面量插值转义特殊字符。 |
| `tests/unit/i18n/noEagerModuleI18n.test.ts:9–47` | `src/components/core/forms/{art-wang-editor,art-drag-verify}/index.vue` 和 `src/components/core/tables/art-table/index.vue` 的 withDefaults 块禁 `$t(`。`src/hooks/core/useTableColumns.ts` 的 SPECIAL_COLUMNS 禁顶层翻译。 | 保存 labelKey，在 `getColumnChecks` 或 computed 中求值。注入语言后 selection、expand、index 应取新译文。 |
| `tests/unit/locales/element-locale.test.ts`、`tests/unit/locales/element-locale-loading.test.ts` | 语言映射、dayjs 与 html lang 同步、主应用和独立 AI 共用 bindElementLocale。冷启动有英文，中文并发加载合并、只提交最新切换、失败可重试、过期失败不回退。 | 复用 `src/locales/element.ts` 和现有切换流程。 |
| `tests/unit/locales/element-popup-zindex.mount.test.ts:52–67` | Dialog 层级 ≥ ELEMENT_Z_INDEX，组件树外 Message 和 MessageBox 层级更高。 | 让独立弹层使用相同的全局层级配置。 |

```js
/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g
/[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/
/连不上/   /登记一个/   /这套|这把/   /写一[条封篇]/   /点一下/
/还没连好|没配好|没发出去|读不出来/   /原来那个|先删掉/
/withDefaults\([\s\S]*?\n\s*\}\)/g
/const SPECIAL_COLUMNS[\s\S]*?=\s*\{[\s\S]*?\n\}/
/\$t\(/
```

## CDC、权限和图标

仅在已授权的工程目录上运行。把 `BOOT_DIR` 指向实际后端检出，`CLOUD_DIR` 留空可显式关闭云仓探测。无权访问真实后端时只能报告局部结果。用 `--out` 保存完整报告，终端只列前 15 个差异。

```sh
node scripts/gate/check-cross-stack-cdc.mjs --boot "$BOOT_DIR" --cloud "$CLOUD_DIR" --out cdc-report.json
node scripts/gate/run-security-scans.mjs --boot "$BOOT_DIR"
```

| 文件 | 判据 | 修复办法 |
| --- | --- | --- |
| `scripts/gate/check-cross-stack-cdc.mjs:39–74,185–215` | `pnpm run check:cdc` 扫 src、modules 的 .vue/.ts，按行匹配下列静态字符串，必须含冒号。无 cloud 仓排除 modules/cloud。默认探测同级 boot/cloud。 | 业务权限码使用字面量。数组、跨行和动态码可能漏检，注释也可能被统计。核对权限清单与按钮行为。 |
| 同脚本 `:76–127,205–215` | Java 仅 src/main/java，读取 SaCheckPermission、StpUtil 指定调用和 PERM_ 常量。SQL 路径含 migration。PC 唯一码 ≥50 且全为 boot 与可用 cloud 授权码的子集，虚构 canary 必须被检出。 | 对齐真实授权与迁移，检查报告中的文件和行号。检查实际后端版本，勿按缺失的样本猜测权限。 |
| 同脚本 `:129–161` | boot 迁移单引号图标集合非空，且全部存在于 `src/assets/icons/offline-icons.json` 的 icons 键。即使 missing=0，图标样本数为 0 也会失败。 | 维护种子清单后执行 `node scripts/gen-offline-icons.mjs`，复核生成文件。 |
| 同脚本 `:163–175,190–215` | 访问 `/v3/api-docs`，默认 localhost:8080，支持 `--api-base`，超时 5 秒。启用时 HTTP 成功且 paths ≥100。 | 使用可用的授权服务。`--skip-openapi` 仅用于明确的离线检查，标注缺失的在线验证。 |
| `scripts/ci/check-offline-icons-vs-boot.sh:69–79,202–261` | 独立 CI 预检要求可读种子 SQL、所选 git ref 有效。已知图标前缀扩展自 extra 和 JSON。种子需被 `scripts/offline-icons.extra.txt` 与离线 JSON 的并集覆盖，多余 extra 仅警告。 | 核实 `BOOT_DIR` 和 `BOOT_REF`，同步前缀、extra、生成器与 JSON。此预检的前缀及并集规则不同于 CDC。 |
| `tests/unit/offline-icons.test.ts:39–144` | src、modules 的 vue/ts/tsx 图标及 extra 必须收录。菜单 ri 线性图标要有可辨识的激活反馈，单体或字节相同图标仅在激活态使用实心徽章。 | 对齐 KNOWN_ICON_PREFIXES、`resolveMenuIcon` 和徽章降级，运行该测试。 |

```js
// CDC 前端
/v-(?:perm|auth)\s*=\s*"'([a-zA-Z0-9:_-]+)'"/g
/v-(?:perm|auth)\s*=\s*'\s*"([a-zA-Z0-9:_-]+)"\s*'/g
/\b(?:hasPerm|hasAuth)\(\s*['"]([a-zA-Z0-9:_-]+)['"]\s*\)/g
// CDC 后端与迁移
/@(?:[a-zA-Z0-9_.]+\.)?SaCheckPermission\((?:value\s*=\s*)?(?:\{([^}]+)\}|"([^"]+)")/g
/StpUtil\.(?:checkPermission|hasPermission|checkPermissionOr|hasPermissionOr)\(([^)]+)\)/g
/PERM_[A-Z0-9_]+\s*=\s*"([a-zA-Z0-9:_-]+)"/g
/["']([a-zA-Z0-9:_-]+:[a-zA-Z0-9:_-]+)["']/g
/'([a-z]+:[a-z0-9-]+:[a-z0-9:-]+)'/g
/'((?:ri|ep|mdi|carbon|lucide|solar|tabler):[a-z0-9-]+)'/g
// 独立种子检查与图标单测
/['"]([a-z][a-z0-9]*(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)['"]/
/['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)['"`]/g
```

## SAST 与扫描器

`scripts/gate/run-security-scans.mjs:219–325,406–486` 的内置检查覆盖 PC 的 src、modules 下 ts/js/vue 和 boot 的 src/main/java。`.semgrep/mugsun-security.yml` 是独立 CLI 规则，以下为触发条件和防御性修复。保留 ESLint 与 CSP 更严格的限制。

| 规则 | 识别条件 | 修复办法 |
| --- | --- | --- |
| `mugsun-vue-no-raw-v-html` | Vue v-html，内置检查要求文件存在 DOMPurify/purifier.sanitize 或命名导入 renderMarkdown。Semgrep 对表达式另有检查。 | 首选纯文本或结构化节点。维护已有富文本时追踪每条数据流，确保渲染前真实净化，不能依赖变量命名。 |
| `mugsun-ts-no-eval-or-function-ctor` | eval 或 new Function | 改为显式函数分派，避免动态执行。 |
| `mugsun-ts-no-document-write` | document.write | 改 Vue 模板或文本节点。 |
| `mugsun-ts-no-raw-innerhtml` | innerHTML 非空且未经指定净化 | 文本用 textContent，富文本通过现有净化入口。 |
| `mugsun-no-hardcoded-secret-token`、`mugsun-ts-no-hardcoded-secret-token` | 内置多语言扫描及 Semgrep generic。后者忽略大小写且另涵盖 scripts。 | 移除敏感数据，夹具只用 `v1`、`t1` 等短值。不要将命中内容写入日志。 |
| `mugsun-java-object-input-stream`、`mugsun-java-runtime-exec`、`mugsun-java-bare-object-mapper-in-security` | 后端不安全反序列化、命令执行、敏感路径裸 ObjectMapper | 标记后端路径交由后端工程处理。 |
| Trivy `:71–105,380–404,479–486` | 双仓 fs offline-scan，vuln / secret / misconfig，HIGH、CRITICAL。两个扫描都须执行成功，秘密、高危及严重配置问题、唯一严重 CVE 均为 0。高危 CVE 统计但不单独阻断。 | 核实扫描器与本地数据就绪，按报告升级或修复。缺少 Trivy 时脚本仍以非零状态退出。 |
| Semgrep `:327–365,432–486` | CLI 可用且存在配置时分别扫描。解析或执行失败阻断，结果按规则、位置去重。汇总须无错误、无命中，负例 TS ≥4、Vue ≥1、Java ≥3。 | 缺 CLI 或规则时如实说明覆盖范围。内置检查通过不能证明外部扫描已运行。 |

```js
/\bv-html\s*=\s*["'][^"']+["']/
/\b(?:DOMPurify|purifier)\.sanitize\s*\(/
/\bimport\s*\{[^}]*\brenderMarkdown\b[^}]*\}\s*from\b/
/\beval\s*\(/
/\bnew\s+Function\s*\(/
/\bdocument\.write\s*\(/
/\.innerHTML\s*=/
/\.innerHTML\s*=\s*(?:''|""|``|(?:DOMPurify|purifier)\.sanitize\()/
/(?:sk-[a-zA-Z0-9]{24,}|ghp_[a-zA-Z0-9]{30,}|AKIA[0-9A-Z]{16})/
/\bnew\s+(?:java\.io\.)?ObjectInputStream\s*\(/
/Runtime\.getRuntime\(\)\.exec\s*\(/
/(?:\/auth\/|\/security\/|\/websocket\/|\/tenant\/|\/oauth\/)/
/\bnew\s+ObjectMapper\s*\(\s*\)/
```

## 构建、CSP 和裁剪

| 入口 | 通过条件 | 修复办法 |
| --- | --- | --- |
| `.github/workflows/ci.yml:19–89` | 先校验种子图标，冻结安装后 vite build，运行无动态执行和预算检查。`src/types/import/auto-imports.d.ts` 与 `components.d.ts` 非空，typecheck、lint、`pnpm exec stylelint "src/**/*.{css,scss,vue}"`、Vitest、裁剪通过。 | 本地 `pnpm run build` 先做 typecheck。CI 的 Stylelint glob 限 src，变更 modules 时显式补跑。 |
| `scripts/ci/check-dist-no-eval.sh:30–59,140–243` · `pnpm run check:dist-eval` | 需 assets、index.html、可提取入口和 JS。扫描 assets/*.js，移除脚本指定的单/双引号 return-this 惯用式后按下列 ERE 匹配。入口和 i18n 敏感 chunk 零容忍。其他命中仅认下列库及内容指纹。 | 消除业务动态求值。保留 i18n 预编译和运行时边界，禁止伪造 chunk 前缀。负例在 `scripts/ci/fixtures/dist-no-eval/`。 |
| `scripts/ci/check-dist-budget.sh:14–113` · `pnpm run check:dist-budget` | 默认每入口 gzip ≤160 KiB，入口加 modulepreload ≤250 KiB。文件不能缺失，初始 JS 禁含 highlight.js 指纹，CSS 禁泄露 `:deep(`。 | 懒加载语言包、高亮与重依赖，修正 scoped 样式。 |
| `scripts/ci/check-module-pruning.sh`、`scripts/ci/vite.pruning.config.ts` · `pnpm run check:module-pruning` | all-off、no-gis、no-track 三次构建。必须有 JS，启用模块应保留目标视图，禁用模块不得残留源码、产物和特定重依赖。GIS 关闭时无 cesium、cesiumStatic 目录。all-off 重跑预算和动态执行检查。 | 保持可选模块的动态边界，核对 gis/workspace、track/overview、ai/app、cloud/overview 与每个模式。 |
| `playwright.ui.config.ts`、`e2e-ui/` | `pnpm run test:ui-check` 的四组合、表单、无障碍和独立应用检查。 | 详见 [界面自查](ui-self-check.md)，手工补 390px 及 PR 证据。 |
| `scripts/ci/run-csp-e2e.sh`、`playwright.csp.config.ts`、`e2e-csp/{csp-enforce,csp-bypass}.spec.ts` | CI 的 nginx + compose enforce 验证响应头、静态缺失资源、登录与菜单零违规、翻译、离线图标、地图、WS、内联事件拦截、采集、回放和报告收集/脱敏/限流。 | 仅在隔离的 CI/本地集成环境使用 `pnpm run test:e2e:csp` 与相应栈。保留策略，不把测试栈配置用于生产。 |

```text
入口         src="[^"]*assets/[^"]+\.js"
敏感块       vue-i18n|@intlify|compileToFunction
动态执行     new Function|eval\(|(^|[^[:alnum:]_])Function\(
初始包       highlight\.js|hljs-keyword
```

| 非敏感第三方 chunk 前缀 | `scripts/ci/check-dist-no-eval.sh:64–136` 还要求的内容 |
| --- | --- |
| `Cesium-*.js`、`cesium-*.js` | Cesium 与 RequestScheduler 或 Cartesian3 中的一项 |
| `form-create-*.js` | formCreate 与 FORM-CREATE-PREFIX、FcDesigner、parseFn 中的一项 |
| `installCanvasRenderer-*.js`、`echarts-*.js` | echarts（忽略大小写）与 GeoJSON |
| `source-map-*.js` | SourceMapConsumer 或 doQuickSort |
| `hogan-*.js` 或非上述前缀的 Hogan 内容命中 | makePartials、wrapMain、hogan（最后一项忽略大小写）同时出现 |

## 结果解读

- Vue 模板和脚本均需通过 `vue-tsc`。`ArtSearchBar` 的清空行为需另测，静态字段声明无法证明运行时一定有值。
- 对新增 API 验证请求对象的实际形状，包括空查询、ID 数组、只读字段剔除与失败传播。Vitest 挂载对话框时使用真实校验组件，同时断言字段错误和保存行为。
- AST 的 `wild=0`、`mislabels=0` 与 canary 仅证明按钮语义。权限测试另查同节点守卫，CDC 再查后端权限集合。`--out` 报告保留每个缺失码最多 3 个来源样本，控制台摘要不完整。
- 登记每条命令的退出码、覆盖范围和失败位置。区分通过、断言失败、前置依赖缺失、未执行。检查整体退出码后再声明全量通过。
