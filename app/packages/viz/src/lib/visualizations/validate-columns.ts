import type { QueryResultData } from '../../types/viz-data'

const MAPPING_ROLES = new Set([
  'x',
  'y',
  'yRight',
  'series',
  'size',
  'category',
  'value',
  'source',
  'target',
])

function columnNames(data: QueryResultData): Set<string> {
  return new Set(data.columns.map((column) => column.name))
}

export interface NamedColumn {
  key: string
  label: string
  appliesTo?: (options: Record<string, unknown>) => boolean
}

export function missingNamedColumns(
  options: Record<string, unknown>,
  keys: readonly NamedColumn[],
  data: QueryResultData
): string[] {
  const names = columnNames(data)
  const problems: string[] = []
  for (const { key, label, appliesTo } of keys) {
    if (appliesTo && !appliesTo(options)) continue
    const value = options[key]
    if (typeof value !== 'string' || value === '') continue
    if (!names.has(value)) {
      problems.push(`The ${label} column "${value}" is not in this query result.`)
    }
  }
  return problems
}

export function missingMappedColumns(
  options: Record<string, unknown>,
  data: QueryResultData
): string[] {
  const mapping = options.columnMapping
  if (mapping == null || typeof mapping !== 'object') return []
  const names = columnNames(data)
  const problems: string[] = []
  for (const [column, role] of Object.entries(mapping as Record<string, unknown>)) {
    if (typeof role !== 'string' || !MAPPING_ROLES.has(role)) continue
    if (!names.has(column)) {
      problems.push(`The ${role} column "${column}" is not in this query result.`)
    }
  }
  return problems
}
