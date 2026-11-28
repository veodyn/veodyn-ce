import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { formatExactNumber } from '../../lib/chart-format'
import { cellKey } from './heatmap-cell-key'
import { sortYCategories } from './heatmap-model-sort'

const NUMERIC_TYPES = new Set(['integer', 'float', 'decimal'])

export const HEATMAP_VALUE_DENSITY_THRESHOLD = 150

export const CLIP_LOWER_PERCENTILE = 2
export const CLIP_UPPER_PERCENTILE = 98

export interface HeatmapCell {
  x: string
  y: string
  value: number
}

export interface HeatmapModel {
  xCategories: string[]
  yCategories: string[]
  cells: Map<string, number>
  min: number
  max: number
  rawMin: number
  rawMax: number
  clipped: boolean
  cellCount: number
  valueLabel: string
  xLabel: string
  yLabel: string
}

interface CellAccumulator {
  sum: number
  valid: number
  rows: number
  min: number
  max: number
}

function observationOf(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw === 'string') {
    if (raw.trim() === '') return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function finalizeCell(cell: CellAccumulator, aggregation: RedashHeatmapOptions['aggregation']): number | null {
  if (aggregation === 'count') return cell.rows
  if (cell.valid === 0) return null
  if (aggregation === 'avg') return cell.sum / cell.valid
  if (aggregation === 'min') return cell.min
  if (aggregation === 'max') return cell.max
  return cell.sum
}

export function resolveColumns(options: RedashHeatmapOptions, data: QueryResultData) {
  const columnMapping = options.columnMapping ?? {}
  const known = new Set(data.columns.map((c) => c.name))
  const mapped = (role: string) => Object.entries(columnMapping).find(([, v]) => v === role)?.[0]
  const resolve = (role: string, fallback: () => string | undefined) => {
    const name = mapped(role)
    if (name === undefined) return fallback()
    return known.has(name) ? name : undefined
  }
  const xCol = resolve('x', () => data.columns[0]?.name)
  const yCol = resolve('y', () => data.columns[1]?.name)
  const valueCol = resolve(
    'value',
    () => data.columns.find((c) => c.name !== xCol && c.name !== yCol && NUMERIC_TYPES.has(c.type))?.name
  )
  return { xCol, yCol, valueCol }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]
  const rank = (p / 100) * (sorted.length - 1)
  const lower = Math.floor(rank)
  const upper = Math.ceil(rank)
  if (lower === upper) return sorted[lower]
  const weight = rank - lower
  return sorted[lower] + (sorted[upper] - sorted[lower]) * weight
}

export function buildHeatmapModel(options: RedashHeatmapOptions, data: QueryResultData): HeatmapModel | null {
  const aggregation = options.aggregation ?? 'sum'
  const { xCol, yCol, valueCol } = resolveColumns(options, data)

  if (!xCol || !yCol || (!valueCol && aggregation !== 'count')) {
    return null
  }

  const xSet = new Set<string>()
  const ySet = new Set<string>()
  const acc = new Map<string, CellAccumulator>()

  for (const row of data.rows) {
    const x = String(row[xCol])
    const y = String(row[yCol])
    xSet.add(x)
    ySet.add(y)
    const key = cellKey(x, y)
    const cell = acc.get(key) ?? { sum: 0, valid: 0, rows: 0, min: Infinity, max: -Infinity }
    cell.rows += 1
    const value = aggregation === 'count' ? null : observationOf(row[valueCol as string])
    if (value !== null) {
      cell.sum += value
      cell.valid += 1
      cell.min = Math.min(cell.min, value)
      cell.max = Math.max(cell.max, value)
    }
    acc.set(key, cell)
  }

  const cells = new Map<string, number>()
  let minVal = Infinity
  let maxVal = -Infinity
  for (const [key, cell] of acc) {
    const finalized = finalizeCell(cell, aggregation)
    if (finalized === null) continue
    cells.set(key, finalized)
    if (finalized < minVal) minVal = finalized
    if (finalized > maxVal) maxVal = finalized
  }

  const rawMin = Number.isFinite(minVal) ? minVal : 0
  const rawMax = Number.isFinite(maxVal) ? maxVal : 0
  const xCategories = Array.from(xSet)
  const yCategories = sortYCategories(Array.from(ySet), xCategories, cells, options.sortRows)

  let min = rawMin
  let max = rawMax
  let clipped = false
  if (options.clipOutliers && cells.size > 0) {
    const sorted = Array.from(cells.values()).sort((a, b) => a - b)
    const clippedMin = percentile(sorted, CLIP_LOWER_PERCENTILE)
    const clippedMax = percentile(sorted, CLIP_UPPER_PERCENTILE)
    if (clippedMin > rawMin || clippedMax < rawMax) {
      min = clippedMin
      max = clippedMax
      clipped = true
    }
  }

  const valueColumn = data.columns.find((c) => c.name === valueCol)
  const valueLabel = valueColumn?.friendly_name || valueColumn?.name || 'Count'
  const xColumn = data.columns.find((c) => c.name === xCol)
  const yColumn = data.columns.find((c) => c.name === yCol)
  const xLabel = xColumn?.friendly_name || xCol
  const yLabel = yColumn?.friendly_name || yCol

  return {
    xCategories,
    yCategories,
    cells,
    min,
    max,
    rawMin,
    rawMax,
    clipped,
    cellCount: xCategories.length * yCategories.length,
    valueLabel,
    xLabel,
    yLabel,
  }
}

export function shouldShowValues(showValues: RedashHeatmapOptions['showValues'], cellCount: number): boolean {
  if (showValues === 'always') return true
  if (showValues === 'never') return false
  return cellCount <= HEATMAP_VALUE_DENSITY_THRESHOLD
}

export function describeHeatmapCell(x: string, y: string, value: number | undefined): string {
  return value != null ? `${x} / ${y}: ${formatExactNumber(value)}` : `${x} / ${y}: no data`
}
