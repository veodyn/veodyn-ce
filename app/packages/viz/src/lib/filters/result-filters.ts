import type { QueryResultData } from '../../types/viz-data'

const FILTER_TYPES = ['filter', 'multi-filter', 'multiFilter']
const MULTI_TYPES = ['multi-filter', 'multiFilter']

function filterTypeOf(name: string): string | null {
  const separator = name.includes('::') ? '::' : name.includes('__') ? '__' : null
  if (!separator) return null

  const parts = name.split(separator)
  const type = parts[1]
  return type && FILTER_TYPES.includes(type) ? type : null
}

export function columnDisplayName(name: string): string {
  return filterTypeOf(name) ? name.split(name.includes('::') ? '::' : '__')[0] : name
}

export function displayColumns<T extends { name: string; friendly_name: string }>(
  columns: T[]
): T[] {
  return columns.map((column) =>
    column.friendly_name === column.name
      ? { ...column, friendly_name: columnDisplayName(column.name) }
      : column
  )
}

export interface ResultFilter {
  name: string
  friendlyName: string
  multiple: boolean
  values: string[]
}

export function detectResultFilters(data: QueryResultData): ResultFilter[] {
  const filters: ResultFilter[] = []

  for (const column of data.columns) {
    const type = filterTypeOf(column.name)
    if (!type) continue

    const seen = new Set<string>()
    for (const row of data.rows) {
      const value = row[column.name]
      if (value != null) seen.add(String(value))
    }

    filters.push({
      name: column.name,
      friendlyName: columnDisplayName(column.name),
      multiple: MULTI_TYPES.includes(type),
      values: [...seen],
    })
  }

  return filters
}

export function applyResultFilters(
  data: QueryResultData,
  selections: Record<string, string[]>
): QueryResultData {
  const active = Object.entries(selections).filter(([, values]) => values.length > 0)
  if (active.length === 0) return data

  return {
    columns: data.columns,
    rows: data.rows.filter((row) =>
      active.every(([name, values]) => values.includes(String(row[name])))
    ),
  }
}
