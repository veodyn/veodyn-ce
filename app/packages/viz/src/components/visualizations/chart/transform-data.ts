import { sortRowsByDateX } from '../../../lib/chart-format'
import type { QueryResultData } from '../../../types/viz-data'
import { indexSeries } from './index-series'
import type { ResolvedChartConfig } from './resolve-config'
import { rightAxisSeriesKey, rightAxisSeriesNamesFor, seriesNamesFor } from './resolve-config'

export function buildChartData(data: QueryResultData, config: ResolvedChartConfig): Record<string, unknown>[] {
  let rows: Record<string, unknown>[]

  if (config.seriesCol) {
    const seriesCol = config.seriesCol
    const groups = new Map<string, Record<string, unknown>>()
    for (const row of data.rows) {
      const x = String(row[config.xCol])
      const group = groups.get(x) ?? { [config.xCol]: row[config.xCol] }
      const seriesName = String(row[seriesCol])
      for (const yCol of config.effectiveYCols) {
        group[seriesName] = row[yCol]
      }
      for (const yRightCol of config.yRightCols) {
        group[rightAxisSeriesKey(yRightCol, seriesName)] = row[yRightCol]
      }
      groups.set(x, group)
    }
    rows = Array.from(groups.values())
  } else {
    rows = data.rows
  }

  if (config.xIsDatetime) {
    rows = sortRowsByDateX(rows, config.xCol)
  }

  if (config.reverseX) {
    rows = [...rows].reverse()
  }

  if (config.indexed) {
    rows = indexSeries(rows, config.xCol, [...seriesNamesFor(config, data), ...rightAxisSeriesNamesFor(config, data)])
  }

  if (config.stacking === 'percent') {
    rows = normalizeToPercent(rows, config.xCol, seriesNamesFor(config, data))
  }

  return rows
}

function normalizeToPercent(
  rows: Record<string, unknown>[],
  xCol: string,
  keys: string[],
): Record<string, unknown>[] {
  return rows.map((row) => {
    const total = keys.reduce((sum, k) => sum + (Number(row[k]) || 0), 0)
    if (total === 0) return row
    const next: Record<string, unknown> = { [xCol]: row[xCol] }
    for (const k of keys) {
      next[k] = ((Number(row[k]) || 0) / total) * 100
    }
    return next
  })
}
