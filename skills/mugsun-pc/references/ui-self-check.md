# 界面自查与 PR 证据

依据 `playwright.ui.config.ts`、`e2e-ui/form-layout.spec.ts`、`e2e-ui/support/session.ts` 和 `.github/pull_request_template.md`。变更界面时，每一项都需截图或具体的不适用原因。缺项阻塞合并。评审者至少亲自看空提交、英文、暗色、390px。

## 自动检查

从仓库根目录执行。先用目标页快速定位，再跑完整矩阵。示例筛选的是已存在的参数页，替换为真实路由。

```sh
UI_CHECK_ONLY='^/system/param$' pnpm run test:ui-check e2e-ui/form-layout.spec.ts --project=en-dark
pnpm run test:ui-check
```

| Playwright project | locale / uiLang | colorScheme / uiTheme | 默认视口 |
| --- | --- | --- | --- |
| `zh-light` | zh-CN / zh | light | 1440 × 900 |
| `en-light` | en-US / en | light | 1440 × 900 |
| `zh-dark` | zh-CN / zh | dark | 1440 × 900 |
| `en-dark` | en-US / en | dark | 1440 × 900 |

- Desktop Chrome，2 workers，零重试，单测超时 20 分钟，断言和操作超时 5 秒。`e2e-ui/warmup.ts` 全局预热。开发服务器默认 localhost:3092，可用 `UI_CHECK_PORT` 改端口。前端路由和浏览器内接口 mock 不验证真实授权或服务端行为。
- 列表报告和 `e2e-ui-report/results.json` 记录结果，产物在 `e2e-ui-report/artifacts`。默认仅失败截图。通过后仍需为 PR 采集成功状态截图，标注路由、语言、主题、视口与操作。使用无敏感信息的中性数据。
- `form-layout.spec.ts:174–205` 从运行中的路由表收集有组件的叶子页，跳过外链、iframe、根路径和 `SKIP_ROUTE`。完整运行要求目标 >10，筛选后要求 >0。新页面须确认实际被访问并打开对应弹窗，不能把其他页面通过视作新页验收。
- `e2e-ui/support/session.ts:38–56` 的文字匹配规则如下。英语按钮需要可识别的可见名称。`NOT_DIALOG` 仅为确实不打开弹窗的页内动作按路由和文字记录原因。

```js
const ADD_RE = /^\s*(\+\s*)?(新增|添加|新建|创建|入库图层|(?:Add|New|Create)\b)/i
const EDIT_RE = /^\s*(编辑|修改|Edit)\s*$/i
const SUBMIT_RE = /^\s*(保存|提交|确定|确认|Save|Submit|OK|Confirm)\s*$/i
const SKIP_ROUTE = /^\/(auth|exception|outside|iframe|lock|redirect)\b|:/
```

- `form-layout.spec.ts:67–163,306–337` 等待详情和布局稳定，再点击最后一个可见弹窗或抽屉 footer 的主按钮，普通表单点击首个匹配按钮。检查校验信息全部进入视口、无重叠或裁切、标签不溢出。检查 `summary` 附件里的已打开弹窗和无法检查项。
- 全量单项目至少 76 个弹窗、138 条错误提示（基线 78、140，各容差 2）。`broken` 和 `problems` 均需为空。`UI_CHECK_ONLY` 跳过这两项数量下限，不能替代全量。暗色还检查 html 上的 dark 类。
- `e2e-ui/a11y-audit.spec.ts` 覆盖登录、工作台/壳层与指定页面，axe 的 wcag2a、wcag2aa、wcag21aa、wcag22aa 标签下 critical/serious 为 0。还要人工检查新页键盘交互。
- `e2e-ui/empty-state-layout.spec.ts` 另测 1440 × 900 和 2560 × 1440 的双轴居中与等高。`standalone-apps.spec.ts` 检查独立应用打开无报错。`auth-ux.spec.ts` 关注布局偏移、键盘和伴随页面。`ai-drawer-focus.spec.ts` 覆盖焦点恢复和加载、失败时可关闭。`feedback-attachment.spec.ts` 及 `flow-user-select.spec.ts` 分别覆盖预览失败提示、按需加载候选人和字段错误。上述覆盖仍需另补 390px。

## 针对 CRUD 的补充检查

- 先输入条件再清空并查询，确认请求成功且不带空筛选字段。改变每页条数后搜索和重置，确认条数保持、每次只发一次列表请求。
- 连点保存，确认只提交一次。校验关联字段的边界值，失败时字段下保留提示，修正后能再次提交。编辑后取消，表格原值不能被草稿改写。
- 挂载测试能验证实际组件的校验、重入与错误反馈。遮挡、对比度、窄屏滚动等仍须在浏览器验证。

## 手工复现

1. 用目标角色进入实际菜单，依次检查加载、正常列表、搜索无结果、重置、翻页、重试和清空最后一页。进入新增时保持全部必填项为空，点击提交。确认请求未发出，逐条查看字段下的错误。修正后再提交，防止重复发送。切换编辑与新增，确认旧值和错误都被清理。
2. 对新增和编辑弹窗切换英文、暗色及两者组合。长标题、帮助文字、表头、行操作、验证文案与分页均需可达。关闭时检查 Esc、取消、点遮罩和未保存提醒。模拟离线及 HTTP 500，检查页面反馈、重试与控制台。
3. 另开浏览器响应式视图，手动设为 **390 CSS px** 宽（例如高 844px），实际检查底层页面和弹窗。滚到最末项并聚焦输入框，确认键盘或固定区域不挡提交。页面根节点 scrollWidth 应不大于 clientWidth，表格内部允许横滚。保留窄屏截图，建议同时覆盖英文暗色。
4. 需要真实链路时另跑 `pnpm run test:smoke`，实际确认菜单、允许与拒绝角色、接口和会话。前端 mock 不能作为跨租户或权限控制的证明。只记录实际完成的检查。

## PR 清单

按下表逐行提供截图或不适用原因。在未获发布授权时只准备证据和待办，不对外提交。

| 项目 | 合格标准 | 建议证据 |
| --- | --- | --- |
| 空着提交 | 每个必填项下方都有完整可见的提示，仅 toast 不合格 | 空表单提交后的全窗及最末字段 |
| 出错状态 | 断网和 500 均有页面错误状态与重试，无未捕获异常 | 两种失败及恢复 |
| 加载中和空数据 | 骨架或加载态，全局空态给下一步，筛选空态可重置 | 加载、空列表、空搜索 |
| 英文 | 按钮、标签、表头、提示无截断和溢出，确需截断时有悬停提示 | 英文列表和长文案弹窗 |
| 暗色 | 无硬编码颜色，文字对比度 ≥4.5:1，图表插图可读 | 暗色两种语言及实测对比度 |
| 窄屏 390px | 页面无横向滚动，浮动按钮、弹窗无遮挡，表格可内滚或转卡片 | 窄屏列表、错误表单和底部操作 |
| 1440px | 按 4/8px 间距对齐，无重叠 | 全屏截图 |
| 文案 | “管理台”等术语一致，部署与发布区分，中文不随意夹英文，输入提示统一“请输入…” | 表单、错误和确认文案 |
| 键盘 | Tab 顺序合理、焦点清晰，Enter 和 Esc 符合预期 | 焦点描边、关闭后焦点回到触发控件 |
| 文档 | 截图与文档站一致，界面变更同步准备 docs PR | 文档截图及关联变更或明确原因 |

## 主题与布局修复

- 颜色跟随 setting store 和 AppConfig。文字用 `var(--art-primary-text)`、`var(--el-text-color-secondary)`，强调和删除用 `var(--el-color-primary)` 与 `var(--el-color-danger)`，边框用 `var(--el-border-color)`，表面用 `var(--el-bg-color)`。不写死 HEX、RGB 或带固定色的变量 fallback。两种主题实测对比度。
- 默认 scoped。`:deep()` 与 `@reference` 分块。Teleport 内容优先组件公开属性、定制类或主题变量，避免跨页面选择器。`color-mix()` 同步考虑现有兼容降级。
- 用 `ArtTable` 内置的 loading、error-message、retry、empty-text、has-active-filters 和 reset-filters。避免再放同级空态。窄屏缩短分页布局、取消冗余固定列、设置 `min-width: 0` 和局部滚动。
- `ElFormItem` 的 prop 必须对齐 model 和规则，避免固定行高挤掉多行英文错误。窄屏可将 label 置顶并限制弹窗宽度。`ElDialog` 明确 `:close-on-click-modal="false"`，保留 footer 主操作与可见焦点。
