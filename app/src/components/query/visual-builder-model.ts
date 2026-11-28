import { isAppError } from '@/lib/errorIds'
import { isDateOnlySqlType, isDateSqlType, isNumericSqlType } from '@/lib/sql-safety'
import { compileVisualQuery } from '@/lib/visual-query'
import { DEFAULT_VIZ_ID } from '@/lib/viz-choices'
import type {
  AiDatasetColumn,
  VisualAggFn,
  VisualAggregate,
  VisualFilter,
  VisualQuerySpec,
  VisualSort,
} from '@/types/ai'

export interface Option {
  label: string
  value: string
}

export const AGGREGATE_FNS: VisualAggFn[] = ['sum', 'avg', 'count', 'min', 'max']
export const FILTER_OPS: VisualFilter['op'][] = ['=', '!=', '>', '>=', '<', '<=', 'like']
export const SORT_DIRECTIONS: Option[] = [
  { label: 'Ascending', value: 'asc' },
  { label: 'Descending', value: 'desc' },
]
export const DEFAULT_LIMIT = 100
export { DEFAULT_VIZ_ID }

export interface VisualDraft {
  dimensions: string[]
  aggregates: VisualAggregate[]
  filters: VisualFilter[]
  sort: VisualSort[]
  limit: string
  vizId: string
}

export function emptyVisualDraft(): VisualDraft {
  return {
    dimensions: [],
    aggregates: [],
    filters: [],
    sort: [],
    limit: String(DEFAULT_LIMIT),
    vizId: DEFAULT_VIZ_ID,
  }
}

export function toOptions(values: readonly string[]): Option[] {
  return values.map((value) => ({ label: value, value }))
}

export function datasetTableName(datasetId: string): string {
  return typeof datasetId === 'string' ? datasetId.replace(/-/g, '_') : ''
}

export function filterInputType(
  column: string,
  columns: readonly AiDatasetColumn[]
): 'text' | 'date' | 'datetime-local' {
  const type = columns.find((c) => c?.name === column)?.type
  if (type == null || !isDateSqlType(type)) return 'text'
  return isDateOnlySqlType(type) ? 'date' : 'datetime-local'
}

export function dimensionColumns(columns: readonly AiDatasetColumn[]): AiDatasetColumn[] {
  return columns.filter((column) => !isNumericSqlType(column.type))
}

export function measureColumns(columns: readonly AiDatasetColumn[]): AiDatasetColumn[] {
  return columns.filter((column) => isNumericSqlType(column.type))
}

export function columnNames(columns: readonly AiDatasetColumn[]): string[] {
  return columns.map((column) => column.name)
}

export function sortOptions(
  dimensions: readonly string[],
  aggregates: readonly VisualAggregate[],
  columns: readonly AiDatasetColumn[]
): Option[] {
  const names = [...dimensions, ...aggregates.map((agg) => agg.alias), ...columnNames(columns)]
  return toOptions([...new Set(names)])
}

export function aliasFor(fn: VisualAggFn, column: string, taken: readonly string[]): string {
  const bare = column.split('.').pop() ?? column
  const base = `${fn}_${bare}`
  if (!taken.includes(base)) return base
  for (let suffix = 2; suffix < 100; suffix += 1) {
    const candidate = `${base}_${suffix}`
    if (!taken.includes(candidate)) return candidate
  }
  return `${base}_${taken.length + 1}`
}

export function toggleMember(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function replaceAt<T>(list: readonly T[], index: number, next: T): T[] {
  return list.map((item, position) => (position === index ? next : item))
}

export function removeAt<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, position) => position !== index)
}

export function parseLimit(text: string): number {
  const trimmed = text.trim()
  if (trimmed === '') return 0
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

export interface CompiledQuery {
  sql: string | null
  error: string | null
}

export function compileSafely(
  spec: VisualQuerySpec,
  columns: readonly AiDatasetColumn[]
): CompiledQuery {
  try {
    return { sql: compileVisualQuery(spec, { columns }), error: null }
  } catch (error) {
    return {
      sql: null,
      error: isAppError(error)
        ? error.message
        : 'These fields cannot be turned into SQL. Adjust them, or continue in the SQL editor.',
    }
  }
}

export function newAggregate(
  measures: readonly AiDatasetColumn[],
  taken: readonly VisualAggregate[]
): VisualAggregate | null {
  const first = measures[0]
  if (!first) return null
  const aliases = taken.map((agg) => agg.alias)
  return { column: first.name, fn: 'sum', alias: aliasFor('sum', first.name, aliases) }
}

export function newFilter(columns: readonly AiDatasetColumn[]): VisualFilter | null {
  const first = columns[0]
  return first ? { column: first.name, op: '=', value: '' } : null
}

export function isIncompleteFilter(filter: VisualFilter): boolean {
  return String(filter?.value ?? '').trim() === ''
}

export function activeFilters(filters: readonly VisualFilter[]): VisualFilter[] {
  return filters.filter((filter) => !isIncompleteFilter(filter))
}

export function newSort(options: readonly Option[]): VisualSort | null {
  const first = options[0]
  return first ? { column: first.value, dir: 'asc' } : null
}
