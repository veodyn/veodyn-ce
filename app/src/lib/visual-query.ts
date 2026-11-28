import type { AiDatasetColumn, VisualAggregate, VisualFilter, VisualQuerySpec, VisualSort } from '@/types/ai'
import {
  assertSafeSqlIdentifier,
  isDateSqlType,
  isNumericLiteral,
  isNumericSqlType,
  normalizeSqlDateLiteral,
  quoteSqlLiteral,
  sqlSafetyError,
} from './sql-safety'

const AGG_FNS = new Set(['sum', 'avg', 'count', 'min', 'max'])
const FILTER_OPS = new Set(['=', '!=', '>', '>=', '<', '<=', 'like'])
const SORT_DIRS = new Set(['asc', 'desc'])

const MAX_COLUMN_PARTS = 4
const MAX_DATASET_PARTS = 3

export interface CompileVisualQueryOptions {
  columns?: readonly AiDatasetColumn[]
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export function needsJoin(spec: VisualQuerySpec): boolean {
  const dataset = typeof spec?.dataset === 'string' ? spec.dataset : ''
  const refsOtherDataset = (name: unknown) => {
    if (typeof name !== 'string' || !name.includes('.')) return false
    return name.slice(0, name.lastIndexOf('.')) !== dataset
  }
  return (
    list<string>(spec?.dimensions).some(refsOtherDataset) ||
    list<VisualAggregate>(spec?.aggregates).some((a) => refsOtherDataset(a?.column)) ||
    list<VisualFilter>(spec?.filters).some((f) => refsOtherDataset(f?.column)) ||
    list<VisualSort>(spec?.sort).some((s) => refsOtherDataset(s?.column))
  )
}

function unqualify(name: string): string {
  const parts = name.split('.')
  return parts[parts.length - 1]
}

function column(name: string, role: string, options: CompileVisualQueryOptions): string {
  const safe = assertSafeSqlIdentifier(name, role, MAX_COLUMN_PARTS)
  const schema = options.columns
  if (schema && !schema.some((c) => c?.name === unqualify(safe))) {
    throw sqlSafetyError(`The ${role} "${safe}" is not a column of this dataset`, { role, value: safe })
  }
  return safe
}

function schemaTypeOf(name: string, options: CompileVisualQueryOptions): string | undefined {
  return options.columns?.find((c) => c?.name === unqualify(name))?.type
}

function renderAggregate(agg: VisualAggregate, options: CompileVisualQueryOptions): { sql: string; alias: string } {
  const fn = agg?.fn
  if (!AGG_FNS.has(fn)) {
    throw sqlSafetyError(`Rejected an unknown aggregate function: "${String(fn)}"`, { fn: String(fn) })
  }
  const arg = agg.column === '*' && fn === 'count' ? '*' : column(agg?.column, 'aggregate column', options)
  const alias = assertSafeSqlIdentifier(agg?.alias, 'aggregate alias', 1)
  return { sql: `${fn}(${arg}) AS ${alias}`, alias }
}

function renderFilterValue(filter: VisualFilter, options: CompileVisualQueryOptions): string {
  const type = schemaTypeOf(filter.column, options)
  if (type != null && isDateSqlType(type)) {
    const literal = normalizeSqlDateLiteral(filter.value)
    if (literal == null) {
      throw sqlSafetyError(
        `The filter on "${filter.column}" needs a date, as YYYY-MM-DD or YYYY-MM-DD hh:mm`,
        { column: filter.column, value: String(filter.value).slice(0, 80) }
      )
    }
    return quoteSqlLiteral(literal)
  }
  if (type != null && isNumericSqlType(type)) {
    if (!isNumericLiteral(filter.value)) {
      throw sqlSafetyError(`The filter on "${filter.column}" needs a numeric value`, {
        column: filter.column,
        value: String(filter.value).slice(0, 80),
      })
    }
    return filter.value
  }
  if (type == null && isNumericLiteral(filter.value)) return filter.value
  return quoteSqlLiteral(filter.value)
}

function renderFilter(filter: VisualFilter, options: CompileVisualQueryOptions): string {
  const col = column(filter?.column, 'filter column', options)
  const op = filter?.op
  if (!FILTER_OPS.has(op)) {
    throw sqlSafetyError(`Rejected an unknown filter operator: "${String(op)}"`, { op: String(op) })
  }
  return `${col} ${op} ${renderFilterValue(filter, options)}`
}

function renderSort(sort: VisualSort, selectable: Set<string>, options: CompileVisualQueryOptions): string {
  const dir = sort?.dir
  if (!SORT_DIRS.has(dir)) {
    throw sqlSafetyError(`Rejected an unknown sort direction: "${String(dir)}"`, { dir: String(dir) })
  }
  const name = assertSafeSqlIdentifier(sort?.column, 'sort column', MAX_COLUMN_PARTS)
  if (options.columns && !selectable.has(name) && !options.columns.some((c) => c?.name === unqualify(name))) {
    throw sqlSafetyError(`The sort column "${name}" is neither a column of this dataset nor a selected alias`, {
      value: name,
    })
  }
  return `${name} ${dir}`
}

function renderLimit(limit: unknown): string {
  if (limit == null) return ''
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 0) {
    throw sqlSafetyError(`Rejected a limit that is not a non-negative integer: "${String(limit)}"`, {
      value: String(limit),
    })
  }
  return limit > 0 ? `\nLIMIT ${limit}` : ''
}

export function compileVisualQuery(spec: VisualQuerySpec, options: CompileVisualQueryOptions = {}): string {
  const dataset = assertSafeSqlIdentifier(spec?.dataset, 'dataset', MAX_DATASET_PARTS)
  if (needsJoin(spec)) {
    throw sqlSafetyError('This query spans more than one dataset. Continue in the SQL editor to write the join.', { dataset })
  }

  const dimensions = list<string>(spec?.dimensions).map((d) => column(d, 'dimension', options))
  const aggregates = list<VisualAggregate>(spec?.aggregates).map((a) => renderAggregate(a, options))
  const selectable = new Set([...dimensions, ...aggregates.map((a) => a.alias)])

  const selectCols = [...dimensions, ...aggregates.map((a) => a.sql)]
  const select = selectCols.length ? selectCols.join(', ') : '*'
  const filters = list<VisualFilter>(spec?.filters).map((f) => renderFilter(f, options))
  const where = filters.length ? `\nWHERE ${filters.join(' AND ')}` : ''
  const group = aggregates.length && dimensions.length ? `\nGROUP BY ${dimensions.join(', ')}` : ''
  const sorts = list<VisualSort>(spec?.sort).map((s) => renderSort(s, selectable, options))
  const order = sorts.length ? `\nORDER BY ${sorts.join(', ')}` : ''

  return `SELECT ${select}\nFROM ${dataset}${where}${group}${order}${renderLimit(spec?.limit)}`
}
