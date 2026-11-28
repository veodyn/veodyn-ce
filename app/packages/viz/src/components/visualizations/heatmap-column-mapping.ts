import type { QueryResultData } from '../../types/viz-data'

const NUMERIC_TYPES = new Set(['integer', 'float', 'decimal'])

export function inferHeatmapColumnMapping(data: QueryResultData): Record<string, 'x' | 'y' | 'value'> {
  const chosen = new Set(data.columns.filter((column) => !NUMERIC_TYPES.has(column.type)).slice(0, 2))
  for (const column of data.columns) {
    if (chosen.size >= 2) break
    chosen.add(column)
  }
  const axes = data.columns.filter((column) => chosen.has(column))
  const value = data.columns.find((column) => !chosen.has(column) && NUMERIC_TYPES.has(column.type))
  if (axes.length < 2 || value == null) return {}
  return { [axes[0].name]: 'x', [axes[1].name]: 'y', [value.name]: 'value' }
}
