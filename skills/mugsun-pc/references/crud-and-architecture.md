# CRUD 与架构

## 标准 CRUD 顺序

1. 查 `src/views/system/param/index.vue` 和 `src/views/system/client/index.vue`。
   明确路由、读写权限、查询字段、ID 类型、分页体、保存路径、删除入参。
   发现契约缺失时明确标注假设，区分本地试验与已验证的后端能力。
2. 在 `src/api/<resource>.ts` 定义类型与 `fetchXxxPage`、`fetchSaveXxx`、`fetchRemoveXxx`。
   保留大整数 ID 的字符串表示。新增与编辑只提交可写字段，按契约传单个 ID 或数组。
3. `src/views/system/<resource>/index.vue` 使用 `<script setup lang="ts">`。
   根容器 `<div class="art-full-height">` 内放 `ArtSearchBar`、`ElCard.art-table-card` 和弹窗。
   卡片内组合 `ArtTableHeader` 与 `ArtTable`，连接列选择、刷新、错误重试、筛选空态和分页。
4. 优先 `useCrud({ listApi, saveApi, removeApi, columnsFactory, label, rowName, persistKey })`。
   标准可配置表格提供稳定唯一的 `persistKey`，与 `columnsFactory` 配套。
   `tableKey`、`persistKey`、`logListOptions` 首参均遵循 `/^[A-Za-z][A-Za-z0-9_-]{0,127}$/`。
   例 `sys-param`。没有列持久化需求时可省略，格式检查只扫描出现的特定字面量。
   列表特例可直接使用 `useTable`。避免与其自动首查重复发请求。
5. 查询调用 `replaceSearchParams(filters)` 后一次 `await fetchData()`，保留用户页大小。
   `ArtSearchBar` 清空时会删除字段，用 `filters.value.name?.trim()` 或读取已清洗的查询事件参数。
   只有已提交的 `searchParams` 决定表格筛选空态。
   重置清理搜索表单后只调用 `await resetSearchParams()`。手动刷新用 `refreshData`。
6. `modules/<resource>-dialog.vue` 用 `ElForm`、带 `prop` 的 `ElFormItem` 和本地化规则。
   新增／编辑调用 `showDialog('add')`、`showDialog('edit', row)`。
   传入 `showDialog` 的初始值会被复制并设为干净快照，编辑草稿需与 `currentRow` 同步。
   接入 `saving`、`canSubmit`、`requestCloseDialog`、`handleSubmit` 及 `handleDelete`。
   自定义保存成功后分别用 `refreshCreate()`、`refreshUpdate()`，删除成功用 `refreshRemove()`。
7. 同步语言包和 `tests/unit/system/<resource>.test.ts`。测试查询转换、保存字段、删除载荷、
   错误与取消。新增交互补挂载或浏览器测试。夹具仅用 `v1`、`t1` 等中性值。
   校验失败须明确断言字段错误与零保存调用。补测重复点击、失败保留草稿与取消。
   交付时列明真实运行结果、缺失前置条件和仍需验证的页面状态。

## 先找对应实现

| 任务 | 入口与边界 |
| --- | --- |
| 页面 | `src/views/system/<resource>/index.vue` 是路由页，子弹窗放同级 `modules/`。`src/router/` 负责路由与守卫。先对照后端菜单完整 path 和 component，确认当前模式是否需要静态注册。 |
| API | `src/api/<resource>.ts`、资源子目录或已有聚合文件。`src/utils/http/index.ts` 负责 baseURL、会话、错误处理、取消、去重和解包。`src/mock/` 是演示数据。 |
| 类型 | `src/types/api/contract.d.ts` 定义 `ApiId`、`ApiPageQuery`、`ApiPageResult<T>`、`ApiEntity<K>`、`ApiRow<K>`。仅用真实的 schema 名。`openapi.d.ts` 由 `pnpm run gen:api` 从已授权的本地 boot 生成。 |
| 列表与表单 | `src/hooks/core/{useCrud,useTable,useTableColumns,useTableColumnPersist}.ts`，`src/components/core/{tables,forms}/`。跨页面业务组件放 `src/components/business/`。 |
| 权限与主题 | `src/store/modules/{user,menu,setting}.ts`、`src/directives/core/{perm,auth}.ts`、`src/config/` 和 `src/assets/styles/core/`。 |
| 可选模块 | 顶层 `modules/{ai,gis,track,cloud}/` 为可裁剪源码。与某个页面局部的 `modules/` 目录区分开。检查 `src/modules/flags.ts`、`vite.config.ts`、`vitest.config.ts` 的现有别名。 |

**两条已验证的生产路径**

- 参数管理见 `src/views/system/param/index.vue:3–86,123–154,196–268,284–298` 和 `modules/param-dialog.vue`。`src/api/system-manage.ts:173–189` 的读取是 `/api/system/param/page`，保存用 `/submit`，移除用 `/remove`，单个 ID 转为数组。其脱敏、特殊校验与自定义保存仅在有对应需求时复用。
- 客户端管理见 `src/views/system/client/index.vue:4–105,264–303,348–357,487–502` 与 `src/api/client.ts`。保存用 `/api/system/client/save`，删除传 ID 数组。新增、编辑、移除有独立权限语义。该页展示移动分页、插槽、更多操作与自定义编辑会话。

## 1. 写下接口契约

为每个动作对齐菜单或按钮码、控制器校验、路径与 HTTP 方法、query/body、分页字段、成功返回。不可凭页面目录推断 `save` 还是 `submit`、`:edit` 还是 `:save`。后端能力缺失时把演示契约标为待核实。

```ts
import request from '@/utils/http'

export function fetchParamPage(params?: ApiPageQuery & { paramName?: string }) {
  return request.get<ApiPageResult<ApiRow<'SysParam'>>>({
    url: '/api/system/param/page',
    params
  })
}

export function fetchSaveParam(data: ApiEntity<'SysParam'>) {
  return request.post<void>({ url: '/api/system/param/submit', data })
}

export function fetchRemoveParam(id: ApiId) {
  return request.post<void>({ url: '/api/system/param/remove', data: [id] })
}
```

- 示例是参数资源的单删写法。API 泛型为解包后的值，正常请求不要再读一层 `.data`。GET 用 `params`，JSON 写操作用 `data`。遇到 POST 的 `@RequestParam` 查看同文件已有 query 用法，避免把参数挪入 JSON。
- 没有生成类型时可用局部 `type` 描述行、表单、查询与分页。保留 `ApiId = string | number`，禁用 `Number(id)` 强转长 ID。新建时省略无效 ID，编辑时保留有效 ID，仅白名单字段进入请求。
- 跟踪 ID 由现有客户端管理。独立场景可从 `@/utils/http/traceId` 导入 `newTraceId()`。仅 GET 与既有流程批量查询可共享在途 Promise。新 POST 不加 `sharePending`。

### 请求边界

- 只传后端可识别的分页键和查询字段。读取可选字符串用 `?.trim()`，空值从 params 中省略。不要透传表格行、路由 query 或整份草稿。
- 白名单保留 `false` 和数字 `0`。仅在 ID 不为空时提交它，移除创建时间等只读元数据。失败时将原异常传给调用方。
- `ApiPageResult<T>.pageNumber` 可缺省。若后端省略它，适配时返回 `{ ...page, pageNumber: page.pageNumber ?? pageNum }`，避免后续页回到第一页。服务器明确返回的页码优先。

## 2. 组装列表

以下为参数页的缩略接线示例。复用现有组件，按真实字段扩充。`ArtSearchBar` 的 items 用 `computed` 组织，包含 `key`、`type`、`label` 和 `props`。`ArtTable` 的列启用 `useSlot: true` 后提供与 `prop` 同名的插槽。

```ts
const { t } = useI18n()
const searchForm = ref<{ paramName?: string }>({})
const searchItems = computed(() => [
  { key: 'paramName', type: 'input', label: t('pages.system.param.fields.paramName'),
    props: { clearable: true } }
])
const columnsFactory = (): ColumnOption[] => [
  { prop: 'paramName', label: t('pages.system.param.fields.paramName'),
    minWidth: 160, showOverflowTooltip: true },
  { prop: 'operation', label: t('pages.system.param.fields.operation'), width: 160, useSlot: true }
]
const {
  data, error, loading, columns, columnChecks, paginationMobile,
  fetchData, refreshData, replaceSearchParams, resetSearchParams, searchParams,
  handleSizeChange, handleCurrentChange, showDialog, handleDelete,
  dialogVisible, dialogType, currentRow, handleSubmit, saving, canSubmit, requestCloseDialog
} = useCrud({
  listApi: fetchParamPage,
  saveApi: fetchSaveParam,
  removeApi: fetchRemoveParam,
  columnsFactory,
  persistKey: 'sys-param',
  label: t('pages.system.param.label'),
  rowName: (row) => row.paramName
})

async function search() {
  replaceSearchParams({ paramName: searchForm.value.paramName?.trim(), pageNum: 1 })
  await fetchData()
}
async function reset() {
  searchForm.value = {}
  await resetSearchParams()
}
```

`ColumnOption` 从 `@/types/component` 导入，`useCrud` 和 `CrudRow` 来自 `@/hooks/core/useCrud`。操作列标题使用本资源的操作文案。示例中的 `sys-param` 属于原表，新表必须换成自己的键。按实际使用解构返回值。

```vue
<div class="art-full-height">
  <ArtSearchBar v-model="searchForm" :items="searchItems" @search="search" @reset="reset" />
  <ElCard class="art-table-card">
    <ArtTableHeader v-model:columns="columnChecks" :loading="loading" @refresh="refreshData">
      <template #left>
        <ElButton v-perm="'sys:param:save'" data-gate-action="create"
          type="primary" @click="showDialog('add')">
          <ArtSvgIcon icon="ri:add-line" class="btn-icon" />{{ t('common.add') }}
        </ElButton>
      </template>
    </ArtTableHeader>
    <ArtTable :data="data as CrudRow[]" :columns="columns" :loading="loading"
      :pagination="paginationMobile" :error-message="error?.message"
      :has-active-filters="!!searchParams.paramName" @retry="refreshData" @reset-filters="reset"
      @pagination:size-change="handleSizeChange" @pagination:current-change="handleCurrentChange">
      <template #operation="{ row }">
        <ElButton v-perm="'sys:param:remove'" data-gate-action="delete" link type="danger"
          @click="handleDelete(row)">
          <ArtSvgIcon icon="ri:delete-bin-line" class="btn-icon" />{{ t('common.delete') }}
        </ElButton>
      </template>
    </ArtTable>
  </ElCard>
  <!-- 将本资源弹窗放在该根元素内 -->
</div>
```

- `src/components/core/forms/art-search-bar/index.vue` 的 `setFieldValue` 会删除清空的键。表单字段按可选值建模，`@search` 可用清洗后的参数。已应用筛选状态读 `searchParams`，用户尚未提交的输入不应改变空态。
- `useCrud.ts:55–103,470–506` 默认 `pageNum: 1`、`pageSize: 20`，`paginationKey` 默认映射 `current → pageNum`、`size → pageSize`。兼容数组和 `records` 加 `totalRow/total`、`pageNumber/current`、`pageSize/size`。特殊返回体提供 `responseAdapter`。
- `useTable.ts:697–754` 的 `replaceSearchParams` 清旧筛选，保留每页条数并回第一页。该方法后查一次即可。`resetSearchParams` 已查数据。`urlSync: { keys: [...] }` 仅放可公开的筛选字段，用 `searchParams` 回填表单。按需启用 `shortcuts`。
- 使用 `useTable({ core: { apiFn, apiParams, columnsFactory }, syncUrl, transform })` 时，它默认首次查询，双参数 API 可接收 `{ signal }`。不再叠加一套挂载取数和分页监听。
- 持久化由 `useCrud` 把 `persistKey` 传给 `useTableColumnPersist` 的 `tableKey`。需要 `columnsFactory` 和稳定的列 `prop`。`/^[A-Za-z][A-Za-z0-9_-]{0,127}$/` 表示字母开头、总长 1–128。运行时 trim 并将冒号转连字符，静态测试直接读原始字面量。不要把权限码当键。
- `ArtTable` 工作台会联动列宽和选择。需要自定义接线时核实 `onHeaderDragend`、`resetColumns`、`handleSelectionChange`，避免重复触发。窄屏取消不必要的固定列，给操作列保留足够宽度。
- `ElTable` 的插槽行可能推断成 `DefaultRow`。向业务函数传参前按字段收窄或做明确的行映射。优先令处理函数接受实际需要的 `CrudRow` 或 ID，避免未经验证的强制断言。

## 3. 权限、编辑与删除

| 机制 | 真实行为 | 使用位置 |
| --- | --- | --- |
| `v-perm` | `src/directives/core/perm.ts` 在 mounted 和 updated 调用 `hasPerm`，用 display 隐藏并可恢复。数组取任一。 | 模板业务动作首选同节点静态单码，保证 CDC 可提取。 |
| `hasPerm` | `src/utils/permission.ts` 读取用户 buttons，支持精确、全局与分段通配。 | 插槽中用同节点 `v-if="hasPerm('sys:param:save')"`，渲染函数将权限判断紧贴 `h(ElButton, …)`。 |
| `v-auth` | `src/directives/core/auth.ts` 查 `route.meta.authList[].authMark`，失败时删除节点。 | 兼容旧路由授权。CDC 识别其字面量，危险按钮门禁仍要求 `v-perm` 或 `hasPerm`。 |
| `useAuth().hasAuth` | `src/hooks/core/useAuth.ts` 在前端模式看 buttons，在后端模式看路由 authMark。 | 仅沿用匹配的旧模式。前端显隐无法替代后端拒绝未授权操作。 |

- 渲染函数示例为 `hasPerm('sys:param:remove') ? h(ElButton, { 'data-gate-action': 'delete', onClick: () => handleDelete(row) }, () => t('common.delete')) : null`。正式行操作补图标。不要把动态拼出的权限码当作跨仓验证依据。
- `showDialog('edit', row)` 复制行。`detailApi(id, signal)` 可补详情，渲染 `detailLoading`、`detailError` 和 `retryDetail`。绑定 `:disabled="!canSubmit"` 与 `:loading="saving"`。`ElDialog` 显式关闭遮罩点击，关闭钩子接 `requestCloseDialog`，取消按钮调用 `requestCloseDialog()`。
- `currentRow` 是内置脏表单检测对象。采用独立草稿时自行连接 `useFormDirtyGuard`。重开清旧值与校验，`validate` 成功后只提交一次。`handleSubmit` 需要提供 `saveApi` 才发请求，失败保留输入并处理拒绝。
- `handleDelete` 使用 `row[idKey]`，删除接口按约定包成数组。批删默认逐个传快照 ID，`bulkRemoveApi` 也是单 ID。高风险操作可用 `dangerConfirm`。独立确认用 `try/catch` 处理取消，业务失败需反馈。
- 将 `showDialog`、`handleDelete` 的输入与 API 形状分开。`saveApi(form: CrudRow)` 和 `removeApi(id: unknown)` 边界可用窄化函数，按真实契约组装数据。

### 表单交互与回归

- 用 `showDialog('add', defaults)` 一次性初始化默认值，使未编辑时关闭不会触发丢弃确认。可让子组件用命名 `defineModel` 与 `currentRow` 共享草稿。编辑只改克隆行，取消交给 `requestCloseDialog()`。
- 保存按钮使用 `data-gate-action="submit"` 和写权限，取消按钮使用 `data-gate-ignore="shell"`。校验进行中也要禁重入，因为 `saving` 在 `handleSubmit` 开始后才生效。提交失败显示可重试提示并保留输入。
- 挂载测试同时断言无效输入下的字段提示和保存次数为 0，修正后只提交一次。跨字段下限变更时重验关联字段。若 Vitest 下 Element Plus 的验证器导出不兼容，对照 `tests/unit/c5/c5_shell_ux.test.ts` 中真实组件的 CJS 入口，保留实际校验。

## 4. 文案与可选模块

- `pages.system.<camelCase>` 放资源文案，先核实 `common`、`table` 能否复用。两个 JSON 同步增加对象与叶键，保持 `{title}` 等命名参数，英文禁中文和全角标点。特殊字面量按 vue-i18n 转义，见 `tests/unit/locales/messages-compile.test.ts`。
- `src/locales/index.ts` 按语言动态导入 JSON，初始 messages 为空。组件 `computed` 或实例内工厂求值，脚本从 `@/locales` 引入 `$t`，保留键到使用时再翻译。避免模块顶层、静态列定义、`withDefaults` 内提前求值。不能靠静态导入两套大语言包修警告。
- `src/modules/flags.ts` 有 `enableAi/Gis/Track/Cloud` 与 `isAiRuntimeOn`、`isGisRuntimeOn`、`isTrackRuntimeOn`、`isCloudRuntimeOn`。构建开关与用户信息中对应 `*Enabled === true` 同时满足才启用。保持路由与依赖的动态导入边界，禁用模块时主包仍能构建。
- `useTableColumns.ts` 的 `SPECIAL_COLUMNS` 存 `labelKey`，`getColumnChecks` 再翻译。懒求值测试只盯特定组件和列定义，新增模块还要自行检查首屏与切换语言。
