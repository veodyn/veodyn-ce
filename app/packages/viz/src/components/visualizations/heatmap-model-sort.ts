import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { cellKey } from './heatmap-cell-key'

function rowRank(y: string, xCategories: string[], cells: Map<string, number>): { total: number; peak: number } {
  let total = 0
  let peak = Number.NEGATIVE_INFINITY
  let seen = 0
  for (const x of xCategories) {
    const value = cells.get(cellKey(x, y))
    if (value == null) continue
    seen += 1
    total += value
    if (value > peak) peak = value
  }
  if (seen === 0) return { total: Number.NEGATIVE_INFINITY, peak: Number.NEGATIVE_INFINITY }
  return { total, peak }
}

export function sortYCategories(
  yCategories: string[],
  xCategories: string[],
  cells: Map<string, number>,
  sortRows: RedashHeatmapOptions['sortRows']
): string[] {
  if (sortRows !== 'total' && sortRows !== 'peak') return yCategories
  const ranks = new Map(yCategories.map((y) => [y, rowRank(y, xCategories, cells)[sortRows]]))
  const rankOf = (y: string) => ranks.get(y) ?? Number.NEGATIVE_INFINITY
  return [...yCategories].sort((a, b) => {
    const left = rankOf(a)
    const right = rankOf(b)
    return left === right ? 0 : right - left
  })
}
