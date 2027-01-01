import {
  closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync,
  realpathSync, rmdirSync, unlinkSync, writeFileSync
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { getRecipe } from './recipes.mjs'
import { inspectBootContracts, MIGRATION_DIALECTS, MIGRATION_FOLDERS, parseMigration } from './inspectors.mjs'
import { RESERVED } from './checker.mjs'

const defaults = [
  { name: 'orderCode', label: '单据编码', enLabel: 'Order code', required: true, searchable: true, maxLength: 64 },
  { name: 'title', label: '标题', enLabel: 'Title', required: true, searchable: true },
  { name: 'status', label: '状态', enLabel: 'Status', type: 'status', searchable: true, required: true },
  { name: 'remark', label: '备注', enLabel: 'Remark', type: 'text' }
]
const types = { string: 'String', text: 'String', status: 'String', date: 'java.time.LocalDate', number: 'java.math.BigDecimal' }
const javaWords = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum '
  + 'extends final finally float for goto if implements import instanceof int interface long native new package private '
  + 'protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while '
  + 'true false null var record yield sealed').split(' '))
const metadata = ['id', 'tenant_id', 'create_time', 'update_time', 'is_deleted', 'create_by', 'update_by']
const main = 'mugsun-boot-core/src/main'
const pascal = value => value[0].toUpperCase() + value.slice(1)
const humanize = name => pascal(name.replace(/([a-z\d])([A-Z])/g, '$1 $2'))
const english = (value, fallback) => typeof value === 'string' && /^[\x20-\x7E]+$/.test(value) && value.trim() ? value : fallback

function verify(condition, message) {
  if (!condition) throw new TypeError(message)
}

function identifier(value, pattern, key) {
  verify(typeof value === 'string' && pattern.test(value), 'Invalid ' + key)
  return value
}

function fieldsFor(input) {
  verify(Array.isArray(input) && input.length > 0, 'Provide at least one field')
  const columns = new Set(metadata)
  const names = new Set([...metadata, 'tenantId', 'createTime', 'updateTime', 'isDeleted', 'createBy', 'updateBy',
    'constructor', 'prototype', 'toString', 'hashCode', 'class', 'operation'])
  return input.map(field => {
    const name = identifier(field.name, /^[a-z][A-Za-z0-9]{0,48}$/, 'field name')
    verify(!javaWords.has(name) && !names.has(name), 'Reserved or duplicate field ' + name)
    names.add(name)
    const raw = field.column ?? name.replace(/[A-Z]/g, c => '_' + c.toLowerCase())
    identifier(raw, /^[a-z][a-z0-9_]{0,62}$/, 'column')
    const column = RESERVED.has(raw) ? 'item_' + raw : raw
    verify(!columns.has(column), 'Reserved or duplicate column ' + column)
    columns.add(column)
    const type = field.type ?? 'string'
    verify(Object.hasOwn(types, type), 'Invalid field type')
    const maxLength = field.maxLength ?? (type === 'text' ? 1000 : type === 'status' ? 24 : 160)
    verify(Number.isInteger(maxLength) && maxLength >= 1 && maxLength <= 4000, 'Invalid maxLength')
    return { name, column, type, maxLength, java: types[type], cap: pascal(name),
      label: String(field.label ?? humanize(name)), enLabel: english(field.enLabel, humanize(name)),
      required: field.required === true, searchable: field.searchable === true }
  })
}

function normalize(spec) {
  const name = identifier(spec.name, /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/, 'feature name')
  const parts = name.split(/[-_]/)
  const kebab = parts.join('-')
  const snake = parts.join('_')
  const model = parts.map(pascal).join('')
  const camel = model[0].toLowerCase() + model.slice(1)
  const domain = identifier(spec.domain ?? 'biz', /^(biz|system)$/, 'domain')
  const defaultPkg = javaWords.has(parts[0]) ? domain : parts[0]
  const pkg = identifier(spec.modulePackage ?? defaultPkg, /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/, 'Java package')
  verify(!pkg.split('.').some(p => javaWords.has(p)), 'Reserved Java package')
  const table = identifier(spec.tableName ?? domain + '_' + snake, /^[a-z][a-z0-9_]{0,62}$/, 'table name')
  verify(!RESERVED.has(table) && camel.length <= 123 && !['constructor', 'prototype'].includes(camel), 'Reserved or oversized identifier')
  const routeName = identifier(spec.routeName ?? model, /^[A-Z][A-Za-z0-9]*$/, 'route name')
  const perm = identifier(spec.permPrefix ?? domain + ':' + kebab, /^[a-z][\w-]*(?::[\w-]+)+$/, 'permission prefix')
  const recipe = getRecipe(spec.recipe ?? 'crud-standard')
  verify(recipe, 'Unknown recipe')
  const targets = spec.targets ?? ['boot', 'pc', 'mobile']
  verify(Array.isArray(targets) && targets.length && targets.every(t => ['boot', 'pc', 'mobile'].includes(t)), 'Invalid targets')
  const fields = fieldsFor(spec.fields ?? defaults)
  const bootDir = spec.bootDir || (spec.outDir && join(spec.outDir, folders.boot))
  let contracts
  if (bootDir && targets.includes('boot')) {
    for (const folder of MIGRATION_FOLDERS) {
      validatePath(spec.bootDir || spec.outDir, join(bootDir, main, folder), true)
    }
    contracts = inspectBootContracts(bootDir)
  }
  // Only reuse a generated preview if its integer version is still the latest.
  // A multipart successor such as 42.1 already puts V42 out of order.
  const { maxV = 0, maxVersion = String(maxV), nextVersion = 1 } = contracts?.flyway ?? {}
  const repeatPreview = !spec.bootDir && maxV > 0 && maxVersion === String(maxV) &&
    existsSync(join(bootDir, main, 'resources/db/migration', `V${maxV}__${snake}.sql`))
  const version = spec.migrationVersion ?? (repeatPreview ? maxV : spec.bootDir || maxV ? nextVersion : 99)
  verify(Number.isInteger(version) && version > 0 && version <= 2147483647, 'Invalid migration version')
  const title = String(spec.title ?? humanize(camel))
  verify(title.trim() && !/[\r\n\0]/.test(title), 'Invalid title')
  const enTitle = english(spec.enTitle, humanize(camel))
  return { kebab, snake, model, camel, domain, pkg, table, routeName, perm, recipe: recipe.id, targets,
    fields, title, enTitle, tenant: spec.tenantScoped !== false, version, url: '/' + domain + '/' + kebab,
    status: fields.find(f => f.type === 'status'), firstId: contracts?.sysMenu.suggestedNextId ?? 1,
    searchable: fields.filter(f => f.searchable && ['string', 'text'].includes(f.type)) }
}

function migration(feature, dialect) {
  const { table, fields, tenant } = feature
  const oracle = dialect === 'oracle'
  const mysql = dialect === 'mysql'
  const sqlserver = dialect === 'sqlserver'
  const varchar = oracle ? 'VARCHAR2' : sqlserver ? 'NVARCHAR' : 'VARCHAR'
  const timestamp = sqlserver ? 'DATETIME2' : mysql ? 'DATETIME' : 'TIMESTAMP'
  const flag = oracle ? 'NUMBER(3)' : mysql ? 'TINYINT' : 'SMALLINT'
  const columns = ['id ' + (oracle ? 'NUMBER(19)' : 'BIGINT') + ' PRIMARY KEY']
  if (tenant) columns.push(`tenant_id ${varchar}(64) NOT NULL`)
  for (const field of fields) {
    const type = field.type === 'number' ? (oracle ? 'NUMBER(18, 2)' : 'DECIMAL(18, 2)')
      : field.type === 'date' ? 'DATE' : `${varchar}(${field.maxLength})`
    columns.push(`${field.column} ${type}${field.required ? ' NOT NULL' : ''}`)
  }
  columns.push('create_time ' + timestamp, 'update_time ' + timestamp,
    'is_deleted ' + flag + (oracle ? ' DEFAULT 0 NOT NULL' : ' NOT NULL DEFAULT 0'))
  let sql = `CREATE TABLE ${table} (\n    ${columns.join(',\n    ')}\n);\n`
  const code = fields.find(field => /(?:^|_)code$/.test(field.column) || /Code$/.test(field.name))
  if (!code) return sql
  const keys = tenant ? ['tenant_id', code.column] : [code.column]
  const partial = dialect === '' || sqlserver
  const expressions = keys.map(column => {
    if (partial) return column
    const expression = `CASE WHEN is_deleted = 0 THEN ${column} END`
    return mysql || dialect === 'og' ? '(' + expression + ')' : expression
  })
  sql += `\nCREATE UNIQUE INDEX uk_${table}_code ON ${table} (\n    ${expressions.join(',\n    ')}\n)${partial ? ' WHERE is_deleted = 0' : ''};\n`
  return sql
}

function sortImports(source) {
  return source.replace(/^(?:import [^\n]+;\n)+/gm, group =>
    group.trimEnd().split('\n').sort().join('\n') + '\n')
}

function bootFiles(f, add, dialects) {
  const { model: M, pkg, fields, tenant, table, version, snake } = f
  const base = 'com.mugsun.boot.' + pkg
  const folder = 'java/' + base.replaceAll('.', '/') + '/'
  const java = (group, suffix, body) => add('boot', main + '/' + folder + group + '/' + M + suffix + '.java',
    `package ${base}.${group};\n\n${sortImports(body)}`)
  const properties = tenant ? [{ name: 'tenantId', cap: 'TenantId', java: 'String' }, ...fields] : fields
  java('entity', '', `import com.mugsun.core.mybatis.base.BaseEntity;
import com.mybatisflex.annotation.Column;
import com.mybatisflex.annotation.Table;

@Table("${table}")
public class ${M} extends BaseEntity {
${properties.map(p => `${p.column ? '    @Column("' + p.column + '")\n' : ''}    private ${p.java} ${p.name};`).join('\n')}

${properties.map(p => `    public ${p.java} get${p.cap}() {
        return ${p.name};
    }

    public void set${p.cap}(${p.java} ${p.name}) {
        this.${p.name} = ${p.name};
    }`).join('\n\n')}
}
`)
  java('mapper', 'Mapper', `import ${base}.entity.${M};
import com.mybatisflex.core.BaseMapper;

public interface ${M}Mapper extends BaseMapper<${M}> {}
`)
  java('service', 'Service', service(f, base))
  java('controller', 'Controller', controller(f, base))
  add('boot', 'mugsun-boot-core/src/test/' + folder + M + 'ServiceTest.java', sortImports(serviceTest(f, base)))
  for (const dialect of dialects ? MIGRATION_DIALECTS : ['']) {
    const suffix = dialect ? '-' + dialect : ''
    add('boot', `${main}/resources/db/migration${suffix}/V${version}__${snake}.sql`, migration(f, dialect))
  }
}

function service(f, base) {
  const { model: M, fields, tenant, searchable, status, camel } = f
  const tx = '@Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)'
  const validation = fields.map(field => {
    const read = `row.get${field.cap}()`
    const invalid = []
    if (field.required) invalid.push(read + ' == null')
    if (field.java === 'String') {
      if (field.required) invalid.push(read + '.isBlank()')
      invalid.push((field.required ? '' : read + ' != null && ') + read + '.length() > ' + field.maxLength)
    }
    return invalid.length ? `        if (${invalid.join(' || ')}) {
            throw new ServiceException("${camel}.invalid.${field.name}");
        }
` : ''
  }).join('')
  const search = searchable.length ? `
        if (keyword != null && !keyword.isBlank()) {
            String pattern = "%" + PageBounds.escapeLike(keyword.trim()) + "%";
            query.where("(${searchable.map(field => field.column + ' LIKE ?').join(' OR ')})", ${searchable.map(() => 'pattern').join(', ')});
        }` : ''
  return `import com.mugsun.boot.common.web.PageBounds;
${tenant ? 'import com.mugsun.boot.tenant.TenantContext;\n' : ''}import ${base}.entity.${M};
import ${base}.mapper.${M}Mapper;
import com.mugsun.core.tool.exception.ServiceException;
import com.mybatisflex.core.paginate.Page;
import com.mybatisflex.core.query.QueryWrapper;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ${M}Service {
    private final ${M}Mapper mapper;

    public ${M}Service(${M}Mapper mapper) {
        this.mapper = mapper;
    }
${tenant ? `
    private String tenantId() {
        String tenant = TenantContext.current();
        if (tenant == null || tenant.isBlank()) {
            throw new ServiceException("${camel}.tenantRequired");
        }
        return tenant;
    }
` : ''}
    public Page<${M}> page(long pageNum, long pageSize, String keyword, String status) {
        QueryWrapper query = QueryWrapper.create();${search}${tenant ? '\n        query.eq("tenant_id", tenantId());' : ''}${status ? `
        if (status != null && !status.isBlank()) {
            query.eq("${status.column}", status.trim());
        }` : ''}
        query.orderBy("id", false);
        return mapper.paginate(PageBounds.num(pageNum), PageBounds.size(pageSize), query);
    }

    ${tx}
    public boolean submit(${M} input) {
        if (input == null) {
            throw new ServiceException("${camel}.invalid");
        }
        ${M} row = input;
${validation}        if (row.getId() == null) {
            row.sanitizeForInsert();${tenant ? '\n            row.setTenantId(tenantId());' : ''}
            if (mapper.insertSelective(row) != 1) {
                throw new ServiceException("${camel}.writeFailed");
            }
        } else {
            QueryWrapper visible = QueryWrapper.create().eq("id", row.getId())${tenant ? '.eq("tenant_id", tenantId())' : ''};
            if (mapper.selectOneByQuery(visible) == null) {
                throw new ServiceException("${camel}.notFound");
            }
            row.sanitizeForUpdate();${tenant ? '\n            row.setTenantId(null);' : ''}
            if (mapper.update(row) != 1) {
                throw new ServiceException("${camel}.writeFailed");
            }
        }
        return true;
    }

    ${tx}
    public boolean remove(List<Long> ids) {
        PageBounds.requireBatchLimit(ids);
        if (ids == null || ids.isEmpty() || ids.stream().anyMatch(id -> id == null || id <= 0)) {
            throw new ServiceException("${camel}.invalid");
        }
        QueryWrapper visible = QueryWrapper.create().in("id", ids)${tenant ? '.eq("tenant_id", tenantId())' : ''};
        if (mapper.deleteByQuery(visible) != ids.stream().distinct().count()) {
            throw new ServiceException("${camel}.notFound");
        }
        return true;
    }
}
`
}

function controller({ model: M, url, perm }, base) {
  return `import cn.dev33.satoken.annotation.SaCheckLogin;
import cn.dev33.satoken.annotation.SaCheckPermission;
import com.mugsun.boot.common.repeat.RepeatSubmit;
import ${base}.entity.${M};
import ${base}.service.${M}Service;
import com.mugsun.core.tool.api.R;
import com.mybatisflex.core.paginate.Page;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("${url}")
@SaCheckLogin
public class ${M}Controller {
    private final ${M}Service service;

    public ${M}Controller(${M}Service service) {
        this.service = service;
    }

    @GetMapping("/page")
    @SaCheckPermission("${perm}:list")
    public R<Page<${M}>> page(@RequestParam(defaultValue = "1") long pageNum,
                               @RequestParam(defaultValue = "20") long pageSize,
                               @RequestParam(required = false) String keyword,
                               @RequestParam(required = false) String status) {
        return R.data(service.page(pageNum, pageSize, keyword, status));
    }

    @PostMapping("/submit")
    @SaCheckPermission("${perm}:save")
    @RepeatSubmit
    public R<Boolean> submit(@RequestBody ${M} input) {
        return R.data(service.submit(input));
    }

    @PostMapping("/remove")
    @SaCheckPermission("${perm}:remove")
    @RepeatSubmit
    public R<Boolean> remove(@RequestBody List<Long> ids) {
        return R.data(service.remove(ids));
    }
}
`
}

function serviceTest({ model: M, tenant, fields }, base) {
  const blank = fields.find(field => field.required && field.java === 'String')
  const value = field => field.type === 'number' ? 'java.math.BigDecimal.ONE'
    : field.type === 'date' ? 'java.time.LocalDate.of(2025, 1, 1)' : field.maxLength === 1 ? '"v"' : '"v1"'
  return `package ${base};

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

${tenant ? 'import com.mugsun.boot.tenant.TenantContext;\n' : ''}import ${base}.entity.${M};
import ${base}.mapper.${M}Mapper;
import ${base}.service.${M}Service;
import com.mugsun.core.tool.exception.ServiceException;
import com.mybatisflex.core.paginate.Page;
import com.mybatisflex.core.query.QueryWrapper;
import java.util.List;
import org.junit.jupiter.api.Test;
${tenant ? 'import org.junit.jupiter.api.AfterEach;\nimport org.junit.jupiter.api.BeforeEach;\n' : ''}
class ${M}ServiceTest {
    private final ${M}Mapper mapper = mock(${M}Mapper.class);
    private final ${M}Service service = new ${M}Service(mapper);
${tenant ? `
    @BeforeEach
    void setTenant() {
        TenantContext.set("s1");
    }

    @AfterEach
    void clearTenant() {
        TenantContext.clear();
    }
` : ''}
    @Test
    void page() {
        Page<${M}> result = new Page<>();
        when(mapper.paginate(anyLong(), anyLong(), any(QueryWrapper.class))).thenReturn(result);
        assertThat(service.page(1, 20, "v1", "s1")).isSameAs(result);
        verify(mapper).paginate(eq(1L), eq(20L), any(QueryWrapper.class));
    }

    @Test
    void submitCreates() {
        ${M} row = new ${M}();
${fields.map(field => `        row.set${field.cap}(${value(field)});`).join('\n')}
        when(mapper.insertSelective(row)).thenReturn(1);
        assertThat(service.submit(row)).isTrue();
        verify(mapper).insertSelective(row);${tenant ? '\n        assertThat(row.getTenantId()).isEqualTo("s1");' : ''}
    }

    @Test
    void submitRejectsBlankInput() {${blank ? `
        ${M} row = new ${M}();
        row.set${blank.cap}(" ");` : ''}
        assertThatThrownBy(() -> service.submit(${blank ? 'row' : 'null'})).isInstanceOf(ServiceException.class);
        verifyNoInteractions(mapper);
    }

    @Test
    void remove() {
        when(mapper.deleteByQuery(any(QueryWrapper.class))).thenReturn(1);
        assertThat(service.remove(List.of(1L))).isTrue();
        verify(mapper).deleteByQuery(any(QueryWrapper.class));
    }
}
`
}

function namedImport(names, source, indent = '  ') {
  const single = `${indent}import { ${names.join(', ')} } from '${source}'`
  if (single.length <= 100) return single
  const inner = indent + '  '
  return `${indent}import {\n${inner}${names.join(',\n' + inner)}\n${indent}} from '${source}'`
}

function apiNames(model) {
  return [`fetch${model}Page`, `fetchSave${model}`, `fetchRemove${model}`]
}

function api(f) {
  const { model: M, url, fields } = f
  return `import request from '@/utils/http'

export type ${M}Row = {
  id?: ApiId
${fields.map(field => `  ${field.name}?: ${field.type === 'number' ? 'number' : 'string'}`).join('\n')}
}

export type ${M}Query = ApiPageQuery & {
  keyword?: string
  status?: string
}

export function to${M}Row(row: Record<string, unknown>): ${M}Row {
  return {
    id: typeof row.id === 'string' || typeof row.id === 'number' ? row.id : undefined,
${fields.map(field => {
    const { name } = field
    const test = `typeof row.${name} === '${field.type === 'number' ? 'number' : 'string'}'`
    const line = `    ${name}: ${test} ? row.${name} : undefined`
    return line.length <= 100 ? line : `    ${name}:\n      ${test} ? row.${name} : undefined`
  }).join(',\n')}
  }
}

export function fetch${M}Page(params?: ${M}Query) {
  return request.get<ApiPageResult<${M}Row>>({
    url: '/api${url}/page',
    params
  })
}

export function fetchSave${M}(row: ${M}Row) {
  const data: ${M}Row = {
    ...(row.id != null && row.id !== '' ? { id: row.id } : {}),
${fields.map(field => `    ${field.name}: row.${field.name}`).join(',\n')}
  }
  return request.post<boolean>({ url: '/api${url}/submit', data })
}

export function fetchRemove${M}(id: ApiId) {
  return request.post<boolean>({ url: '/api${url}/remove', data: [id] })
}
`
}

function apiTest({ model: M, url, kebab, fields }) {
  const field = fields[0]
  const value = field.type === 'number' ? '1' : field.type === 'date' ? "'2025-01-01'" : "'v1'"
  return `import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from '@/utils/http'
${namedImport([...apiNames(M), `type ${M}Query`, `type ${M}Row`], '@/api/' + kebab, '')}

vi.mock('@/utils/http', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

describe('${M} API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('pages with the applied filters', async () => {
    const params: ${M}Query = { pageNum: 1, pageSize: 20, keyword: 'v1' }
    await fetch${M}Page(params)
    const url = '/api${url}/page'
    expect(request.get).toHaveBeenCalledWith({ url, params })
  })

  it('submits only editable fields and preserves string IDs', async () => {
    const row: ${M}Row = { id: '1', ${field.name}: ${value} }
    const source = { ...row, createTime: 'v1' }
    await fetchSave${M}(source)
    const url = '/api${url}/submit'
    expect(request.post).toHaveBeenCalledWith({ url, data: row })
  })

  it('removes by ID array', async () => {
    await fetchRemove${M}('1')
    const url = '/api${url}/remove'
    expect(request.post).toHaveBeenCalledWith({ url, data: ['1'] })
  })
})
`
}

function view(f) {
  const { model: M, routeName, domain, camel, kebab, fields, status, perm, searchable } = f
  const key = `pages.${domain}.${camel}`
  const filters = [...(searchable.length ? ['keyword'] : []), ...(status ? ['status'] : [])]
  const title = fields.find(field => field.name === 'title') ?? fields[0]
  const operation = `    { prop: 'operation', label: t('${key}.operation'), width: 190, useSlot: true }`
  return `<template>
  <div class="${kebab}-page art-full-height">
    <ArtSearchBar v-model="searchForm" :items="searchItems" @search="search" @reset="reset" />
    <ElCard class="art-table-card">
      <ArtTableHeader v-model:columns="columnChecks" :loading="loading" @refresh="refreshData">
        <template #left>
          <ElButton
            v-perm="'${perm}:save'"
            data-gate-action="create"
            type="primary"
            @click="showDialog('add')"
          >
            <ArtSvgIcon icon="ri:add-line" class="btn-icon" />
            {{ t('${key}.create') }}
          </ElButton>
        </template>
      </ArtTableHeader>
      <ArtTable
        :data="data as CrudRow[]"
        :columns="columns"
        :loading="loading"
        :pagination="paginationMobile"
        :error-message="error?.message"
        :has-active-filters="${filters.map(name => '!!searchParams.' + name).join(' || ') || 'false'}"
        @retry="refreshData"
        @reset-filters="reset"
        @pagination:size-change="handleSizeChange"
        @pagination:current-change="handleCurrentChange"
      >${status ? `
        <template #${status.name}="{ row }">
          <ElTag>{{ row.${status.name} }}</ElTag>
        </template>` : ''}
        <template #operation="{ row }">
          <ElButton
            v-perm="'${perm}:save'"
            data-gate-action="edit"
            link
            type="primary"
            @click="showDialog('edit', row)"
          >
            <ArtSvgIcon icon="ri:edit-line" class="btn-icon" />
            {{ t('${key}.edit') }}
          </ElButton>
          <ElButton
            v-perm="'${perm}:remove'"
            data-gate-action="delete"
            link
            type="danger"
            :loading="removing === row.id"
            @click="removeRow(row)"
          >
            <ArtSvgIcon icon="ri:delete-bin-line" class="btn-icon" />
            {{ t('${key}.delete') }}
          </ElButton>
        </template>
      </ArtTable>
    </ElCard>
    <${M}Dialog
      v-model="dialogVisible"
      :row="currentRow"
      :type="dialogType"
      :saving="saving"
      :can-submit="canSubmit"
      @cancel="requestCloseDialog()"
      @submit="handleSubmit"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { ElButton, ElCard, ${status ? 'ElTag, ' : ''}ElMessage, ElMessageBox } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import ArtSearchBar from '@/components/core/forms/art-search-bar/index.vue'
  import ArtTableHeader from '@/components/core/tables/art-table-header/index.vue'
  import ArtTable from '@/components/core/tables/art-table/index.vue'
  import ArtSvgIcon from '@/components/core/base/art-svg-icon/index.vue'
  import { useCrud, type CrudRow } from '@/hooks/core/useCrud'
  import type { ColumnOption } from '@/types/component'
${namedImport([...apiNames(M), `to${M}Row`], '@/api/' + kebab)}
  import ${M}Dialog from './modules/${kebab}-dialog.vue'

  defineOptions({ name: '${routeName}' })

  const { t } = useI18n()
  const removing = ref<string | number>()
  const searchForm = ref<{
    keyword?: string
    status?: string
  }>({})
  const searchItems = computed(() => [${filters.length ? '\n' : ''}${filters.map(name => `    {
      key: '${name}',
      type: 'input',
      label: t('${key}.${name}'),
      props: { clearable: true }
    }`).join(',\n')}${filters.length ? '\n  ' : ''}])
  const columnsFactory = (): ColumnOption[] => [
${fields.map(field => `    {
      prop: '${field.name}',
      label: t('${key}.fields.${field.name}'),
      minWidth: 140,
      ${field === status ? 'useSlot: true' : 'showOverflowTooltip: true'}
    },`).join('\n')}
${operation.length <= 100 ? operation : `    {
      prop: 'operation',
      label: t('${key}.operation'),
      width: 190,
      useSlot: true
    }`}
  ]

  const {
    data,
    error,
    loading,
    columns,
    columnChecks,
    paginationMobile,
    fetchData,
    refreshData,
    replaceSearchParams,
    resetSearchParams,${filters.length ? '\n    searchParams,' : ''}
    handleSizeChange,
    handleCurrentChange,
    showDialog,
    dialogVisible,
    dialogType,
    currentRow,
    handleSubmit,
    saving,
    canSubmit,
    requestCloseDialog,
    refreshRemove
  } = useCrud({
    listApi: fetch${M}Page,
    saveApi: (row: CrudRow) => fetchSave${M}(to${M}Row(row)),
    removeApi: (id: unknown) => {
      if (typeof id !== 'string' && typeof id !== 'number') {
        throw new TypeError(t('${key}.required'))
      }
      return fetchRemove${M}(id)
    },
    columnsFactory,
    get label() {
      return t('${key}.label')
    },
    rowName: (row) => String(row.${title.name} ?? ''),
    persistKey: '${camel}Table'
  })

  async function search() {
${filters.length ? `    replaceSearchParams({
${filters.map(name => `      ${name}: searchForm.value.${name}?.trim() || undefined,`).join('\n')}
      pageNum: 1
    })` : '    replaceSearchParams({ pageNum: 1 })'}
    await fetchData()
  }

  async function reset() {
    searchForm.value = {}
    await resetSearchParams()
  }

  async function removeRow(row: CrudRow) {
    if (removing.value != null) return
    const id = typeof row.id === 'string' || typeof row.id === 'number' ? row.id : undefined
    if (id == null) return
    removing.value = id
    try {
      const confirmed = await ElMessageBox.confirm(
        t('${key}.confirmDelete') + ' ' + String(row.${title.name} ?? id),
        t('${key}.delete'),
        { type: 'warning' }
      ).catch(() => false)
      if (!confirmed) return
      await fetchRemove${M}(id)
      ElMessage.success(t('${key}.removed'))
      await refreshRemove()
    } finally {
      removing.value = undefined
    }
  }
</script>

<style scoped lang="scss">
  .${kebab}-page {
    min-width: 0;
    color: var(--el-text-color-primary);
  }

  .btn-icon {
    margin-inline-end: 4px;
  }
</style>
`
}

function dialog({ model: M, fields, kebab, domain, camel, perm }) {
  const key = `pages.${domain}.${camel}`
  const controls = new Set(['ElButton', 'ElDialog', 'ElForm', 'ElFormItem'])
  const required = fields.filter(field => field.required)
  const inputs = fields.map(field => {
    const control = field.type === 'number' ? 'ElInputNumber' : field.type === 'date' ? 'ElDatePicker' : 'ElInput'
    controls.add(control)
    const options = field.type === 'date' ? 'type="date" value-format="YYYY-MM-DD"'
      : field.type === 'number' ? ':precision="2"'
        : (field.type === 'text' ? 'type="textarea" ' : '') + `:maxlength="${field.maxLength}"`
    const attrs = [`:label="t('${key}.fields.${field.name}')"`, `prop="${field.name}"`]
    const start = '      <ElFormItem ' + attrs.join(' ') + '>'
    return `${start.length <= 100 ? start : '      <ElFormItem\n        ' + attrs.join('\n        ') + '\n      >'}
        <${control} v-model="formModel.${field.name}" ${options} />
      </ElFormItem>`
  })
  return `<template>
  <ElDialog
    v-model="dialogVisible"
    :title="dialogTitle"
    :close-on-click-modal="false"
    :before-close="cancel"
    width="min(540px, 94vw)"
    destroy-on-close
  >
    <ElForm ref="form" :model="formModel" :rules="rules" label-position="top" @submit.prevent>
${inputs.join('\n')}
    </ElForm>
    <template #footer>
      <ElButton data-gate-ignore="shell" :disabled="saving" @click="cancel">
        {{ t('${key}.cancel') }}
      </ElButton>
      <ElButton
        v-perm="'${perm}:save'"
        :data-gate-action="type === 'add' ? 'create' : 'edit'"
        type="primary"
        :loading="saving"
        :disabled="validating || !canSubmit"
        @click="submit"
      >
        {{ t('${key}.save') }}
      </ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue'
${namedImport([...controls, 'type FormInstance', 'type FormRules'], 'element-plus')}
  import { useI18n } from 'vue-i18n'
  import type { CrudRow } from '@/hooks/core/useCrud'
${namedImport([`to${M}Row`, `type ${M}Row`], '@/api/' + kebab)}

  const props = defineProps<{
    row: CrudRow
    type: string
    saving: boolean
    canSubmit: boolean
  }>()
  const emit = defineEmits<{
    cancel: []
    submit: [row: CrudRow]
  }>()
  const dialogVisible = defineModel<boolean>({ required: true })
  const { t } = useI18n()
  const form = ref<FormInstance>()
  const formModel = reactive<${M}Row>({})
  const validating = ref(false)
  const dialogTitle = computed(() => {
    if (props.type === 'add') return t('${key}.create')
    return t('${key}.edit')
  })

  watch(
    [dialogVisible, () => props.row],
    ([open, row]) => {
      if (!open) return
      Object.assign(formModel, to${M}Row(row))
      form.value?.clearValidate()
    },
    { immediate: true, deep: true }
  )

${required.length ? `  const rules = computed<FormRules>(() => {
    const message = t('${key}.required')
    return {
${required.map(field => `      ${field.name}: [{ required: true, ${field.java === 'String' ? 'whitespace: true, ' : ''}message, trigger: 'blur' }]`).join(',\n')}
    }
  })` : '  const rules = computed<FormRules>(() => ({}))'}

  function cancel() {
    if (!props.saving && !validating.value) emit('cancel')
  }

  async function submit() {
    if (!form.value || validating.value || !props.canSubmit || props.saving) return
    validating.value = true
    try {
      if (await form.value.validate().catch(() => false)) {
        emit('submit', { ...formModel })
      }
    } finally {
      validating.value = false
    }
  }
</script>
`
}

function mobile({ title }) {
  const text = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('{', '&#123;')
  return `<template>
  <ms-page auto-theme>
    <ms-search v-model="keyword" />
    <ms-list-page>
      <ms-empty v-if="visible.length === 0" />
      <view v-for="item in visible" :key="item.id" class="work-row">
        <text class="work-title">{{ item.title }}</text>
      </view>
    </ms-list-page>
    <template #footer>
      <view class="work-footer">
        <text class="work-title">${text} · {{ visible.length }}</text>
      </view>
    </template>
    <template #overlay>
      <view v-if="errorMessage.length > 0" class="work-error">
        <text class="work-title">{{ errorMessage }}</text>
      </view>
    </template>
  </ms-page>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'

  type ListItem = { id: string; title: string }
  const keyword = ref('')
  const rows = ref<ListItem[]>([])
  const errorMessage = ref('')
  const visible = computed(() => rows.value.filter(item => item.title.includes(keyword.value.trim())))
</script>

<style>
  .work-row {
    padding: 16px;
    background-color: var(--ms-color-bg-elevated, white);
  }
  .work-title {
    color: var(--ms-color-text, black);
  }
  .work-footer {
    padding: 12px;
    background-color: var(--ms-color-bg, white);
  }
  .work-error {
    padding: 16px;
    background-color: var(--ms-color-bg-elevated, white);
  }
</style>
`
}

function locales({ title, enTitle, fields, domain, camel }) {
  const labels = {
    zh: { label: title, keyword: '关键词', status: '状态', operation: '操作', create: '新增', edit: '编辑',
      delete: '删除', save: '保存', cancel: '取消', required: '请填写必填项', confirmDelete: '确认删除此记录？', removed: '已删除' },
    en: { label: enTitle, keyword: 'Keyword', status: 'Status', operation: 'Actions', create: 'Create', edit: 'Edit',
      delete: 'Delete', save: 'Save', cancel: 'Cancel', required: 'This field is required', confirmDelete: 'Delete this record?', removed: 'Record deleted' }
  }
  const patch = {}
  for (const lang of ['zh', 'en']) {
    const names = fields.map(field => [field.name, lang === 'zh' ? field.label : field.enLabel])
    patch[lang] = { pages: { [domain]: { [camel]: { ...labels[lang], fields: Object.fromEntries(names) } } } }
  }
  return patch
}

function plainObject(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
}

function merge(target, patch, prefix = '') {
  verify(plainObject(target), 'Locale conflict at ' + (prefix || '<root>'))
  for (const [name, value] of Object.entries(patch)) {
    const key = prefix ? prefix + '.' + name : name
    if (!Object.hasOwn(target, name)) {
      target[name] = value
    } else if (plainObject(value)) {
      merge(target[name], value, key)
    } else {
      verify(target[name] === value, 'Locale conflict at ' + key)
    }
  }
}

function snippets(f) {
  const { camel, routeName, url, title, fields, perm, firstId } = f
  const messages = { invalid: 'Invalid input', tenantRequired: 'Tenant is required', notFound: 'Record not found', writeFailed: 'Save failed' }
  for (const field of fields) messages['invalid.' + field.name] = 'Invalid ' + field.enLabel
  const bootI18nEn = Object.entries(messages).map(([key, value]) => camel + '.' + key + '=' + value).join('\n')
  return {
    tenantPackageModules: `GATED.put("${url}", Set.of("${routeName}"));`,
    bootI18nEn,
    sysMenuSql: `-- Draft only. Verify parent, menu IDs and column names before applying.
INSERT INTO sys_menu (id, menu_name, path, component, perms)
VALUES (${firstId}, '${title.replaceAll("'", "''")}', '${url}', '${url.slice(1)}/index', '${perm}:list');
-- Button permissions: ${perm}:save, ${perm}:remove`
  }
}

const folders = { boot: 'mugsun-boot', pc: 'mugsun-pc', mobile: 'mugsun-app' }

// Trust the caller's chosen root (including macOS aliases), not links below it.
function canonicalRoot(input) {
  verify(typeof input === 'string' && input && !input.split(/[\\/]/).includes('..'), 'Invalid target root')
  const missing = []
  let ancestor = resolve(input)
  while (!lstatSync(ancestor, { throwIfNoEntry: false })) {
    missing.unshift(basename(ancestor))
    ancestor = dirname(ancestor)
  }
  const root = realpathSync(ancestor)
  verify(lstatSync(root).isDirectory(), 'Expected a target directory')
  return join(root, ...missing)
}

function validatePath(root, path, directory = false) {
  const child = relative(root, path)
  verify(child && !isAbsolute(child) && !child.split(sep).includes('..'), 'Invalid output path')
  let part = root
  for (const segment of child.split(sep)) {
    part = join(part, segment)
    const stat = lstatSync(part, { throwIfNoEntry: false })
    if (!stat) break
    verify(!stat.isSymbolicLink(), 'Refusing to write through a symbolic link')
    verify(part !== path || directory ? stat.isDirectory() : stat.isFile(), 'Invalid output path')
  }
}

function applyFiles(files, originals) {
  const created = []
  const dirs = []
  const changed = []
  const written = []
  function ensureDirectory(path) {
    if (existsSync(path)) return
    ensureDirectory(dirname(path))
    mkdirSync(path)
    dirs.push(path)
  }
  try {
    for (const file of files) {
      if (file.action === 'unchanged') continue
      const path = file.path
      ensureDirectory(dirname(path))
      if (file.action === 'merge') {
        changed.push(path)
        writeFileSync(path, file.content)
      } else {
        const fd = openSync(path, 'wx')
        created.push(path)
        try {
          writeFileSync(fd, file.content)
        } finally {
          closeSync(fd)
        }
      }
      written.push(path)
    }
    return written
  } catch (failure) {
    const errors = []
    function undo(paths, restore) {
      for (const path of paths.reverse()) {
        try {
          restore(path)
        } catch (error) {
          errors.push(error)
        }
      }
    }
    undo(changed, path => writeFileSync(path, originals.get(path)))
    undo(created, unlinkSync)
    undo(dirs, rmdirSync)
    if (errors.length) throw new AggregateError([failure, ...errors], 'Apply failed and rollback was incomplete')
    throw failure
  }
}

// A second auto-versioned apply must never schedule another CREATE TABLE for
// the same feature. An explicit version must not shadow a Java migration either.
function checkMigrationSlot(bootDir, feature) {
  const name = `V${feature.version}__${feature.snake}.sql`
  for (const folder of MIGRATION_FOLDERS) {
    const path = join(bootDir, main, folder)
    if (!existsSync(path)) continue
    for (const file of readdirSync(path)) {
      const migration = parseMigration(file, 'V')
      if (!migration || (file === name && folder.startsWith('resources/'))) continue
      const { version, description } = migration
      verify(version.length !== 1 || version[0] !== feature.version, 'Flyway version is already in use')
      verify(description !== feature.snake, 'Feature already has a Flyway migration. Review it before applying again.')
      // Requested versions are integers. Every remaining tuple with this major is newer.
      verify(version[0] < feature.version, 'Flyway version is out of order')
    }
  }
}

export function scaffoldFeature(spec) {
  verify(spec && typeof spec === 'object', 'Expected a feature specification')
  spec = { ...spec }
  for (const key of ['outDir', 'bootDir', 'pcDir', 'mobileDir']) {
    if (spec[key] != null) spec[key] = canonicalRoot(spec[key])
  }
  const originals = new Map()
  const f = normalize(spec)
  const dryRun = spec.apply !== true || spec.dryRun === true
  const files = []
  const i18nPatch = locales(f)
  function add(target, relativePath, content, action = 'create') {
    const root = spec[target + 'Dir'] || (spec.outDir && join(spec.outDir, folders[target]))
    verify(dryRun || root, 'Apply requires outDir or a directory for ' + target)
    const path = root ? resolve(root, relativePath) : join(folders[target], relativePath)
    files.push({ target, relativePath, path, content, action })
  }
  if (f.targets.includes('boot')) bootFiles(f, add, spec.writeDialects !== false)
  if (f.targets.includes('pc')) {
    const folder = `src/views/${f.domain}/${f.kebab}`
    add('pc', `src/api/${f.kebab}.ts`, api(f))
    add('pc', folder + '/index.vue', view(f))
    add('pc', `${folder}/modules/${f.kebab}-dialog.vue`, dialog(f))
    add('pc', `tests/unit/${f.domain}/${f.kebab}.test.ts`, apiTest(f))
    if (spec.mergeLocales !== false && spec.pcDir) {
      const paths = ['zh', 'en'].map(lang => [lang, 'src/locales/langs/' + lang + '.json'])
      for (const [, path] of paths) validatePath(spec.pcDir, join(spec.pcDir, path))
      if (paths.every(([, path]) => existsSync(join(spec.pcDir, path)))) {
        for (const [lang, path] of paths) {
          const file = join(spec.pcDir, path)
          const bytes = readFileSync(file)
          originals.set(file, bytes)
          const source = bytes.toString('utf8')
          const data = JSON.parse(source.replace(/^\uFEFF/, ''))
          merge(data, i18nPatch[lang])
          const indent = source.match(/\n([ \t]+)"/)?.[1] ?? '  '
          add('pc', path, JSON.stringify(data, null, indent) + '\n', 'merge')
        }
      }
    }
  }
  if (f.targets.includes('mobile')) add('mobile', `pages/${f.kebab}/index.uvue`, mobile(f))
  let written = []
  if (!dryRun) {
    if (f.targets.includes('boot')) checkMigrationSlot(spec.bootDir || join(spec.outDir, folders.boot), f)
    for (const file of files) {
      validatePath(spec[file.target + 'Dir'] || spec.outDir, file.path)
      if (file.action === 'create' && existsSync(file.path)) {
        verify(readFileSync(file.path, 'utf8') === file.content, 'Existing file differs: ' + file.relativePath)
        file.action = 'unchanged'
      }
    }
    written = applyFiles(files, originals)
  }
  // Only return the patch, never echo unrelated host translations.
  for (const file of files) if (file.action === 'merge') delete file.content
  return { dryRun, recipe: f.recipe, guidance: getRecipe(f.recipe), name: f.kebab, tableName: f.table, routeName: f.routeName,
    permPrefix: f.perm, migrationVersion: f.version, files, written, i18nPatch, snippets: snippets(f) }
}
