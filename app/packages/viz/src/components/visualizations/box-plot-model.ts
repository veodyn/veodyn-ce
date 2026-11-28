import type { QueryResultData } from '../../types/viz-data'
import type { RedashBoxPlotOptions } from '../../services/redash/visualization-options'
import { formatExactNumber } from '../../lib/chart-format'

export interface BoxStats {
  category: string
  min: number
  q1: number
  median: number
  q3: number
  max: number
  outliers: number[]
}

export interface BoxPlotModel {
  boxes: BoxStats[]
  domainMin: number
  domainMax: number
  ticks: number[]
}

export const EMPTY_BOX_PLOT_MODEL: BoxPlotModel = { boxes: [], domainMin: 0, domainMax: 1, ticks: [] }

const NUMERIC_TYPES = new Set(['integer', 'float', 'decimal'])

export function resolveBoxPlotColumns(
  options: RedashBoxPlotOptions,
  data: QueryResultData
): { categoryCol?: string; valueCol?: string } {
  const columnMapping = options.columnMapping ?? {}
  const categoryCol = Object.entries(columnMapping).find(([, v]) => v === 'category')?.[0] || data.columns[0]?.name
  const valueCol =
    Object.entries(columnMapping).find(([, v]) => v === 'value')?.[0]
    || data.columns.find((c) => c.name !== categoryCol && NUMERIC_TYPES.has(c.type))?.name
  return { categoryCol, valueCol }
}

function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export function computeBoxStats(category: string, values: number[]): BoxStats {
  const sorted = [...values].sort((a, b) => a - b)
  const q1 = percentile(sorted, 25)
  const median = percentile(sorted, 50)
  const q3 = percentile(sorted, 75)
  const iqr = q3 - q1
  const lowerFence = q1 - 1.5 * iqr
  const upperFence = q3 + 1.5 * iqr

  const inRange = sorted.filter((v) => v >= lowerFence && v <= upperFence)
  const outliers = sorted.filter((v) => v < lowerFence || v > upperFence)

  return {
    category,
    min: inRange[0] ?? sorted[0],
    q1,
    median,
    q3,
    max: inRange[inRange.length - 1] ?? sorted[sorted.length - 1],
    outliers,
  }
}

const DOMAIN_PADDING = 0.05
const FLAT_PADDING = 0.05
const FLAT_PADDING_FLOOR = 0.5
const TICK_TARGET = 5

export function computeBoxPlotDomain(boxes: BoxStats[]): { domainMin: number; domainMax: number } {
  const values = boxes.flatMap((b) => [b.min, b.max, ...b.outliers])
  if (values.length === 0) return { domainMin: 0, domainMax: 1 }
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo
  const pad = span > 0 ? span * DOMAIN_PADDING : Math.max(Math.abs(hi) * FLAT_PADDING, FLAT_PADDING_FLOOR)
  return { domainMin: lo - pad, domainMax: hi + pad }
}

export function computeAxisTicks(domainMin: number, domainMax: number): number[] {
  const span = domainMax - domainMin
  if (!(span > 0)) return [domainMin]
  const rawStep = span / (TICK_TARGET - 1)
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const normalized = rawStep / magnitude
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude
  const first = Math.ceil(domainMin / step) * step
  const ticks: number[] = []
  const limit = domainMax + step * 1e-9
  for (let i = 0; first + i * step <= limit; i += 1) ticks.push(Number((first + i * step).toPrecision(12)))
  return ticks
}

export function buildBoxPlotModel(data: QueryResultData, categoryCol: string, valueCol: string): BoxPlotModel {
  const grouped = new Map<string, number[]>()
  for (const row of data.rows) {
    const category = String(row[categoryCol])
    const value = Number(row[valueCol])
    if (!Number.isFinite(value)) continue
    const values = grouped.get(category) ?? []
    values.push(value)
    grouped.set(category, values)
  }

  const boxes = Array.from(grouped.entries()).map(([category, values]) => computeBoxStats(category, values))
  if (boxes.length === 0) return EMPTY_BOX_PLOT_MODEL

  const { domainMin, domainMax } = computeBoxPlotDomain(boxes)
  return { boxes, domainMin, domainMax, ticks: computeAxisTicks(domainMin, domainMax) }
}

export function boxSummaryRows(box: BoxStats): { label: string; value: string }[] {
  return [
    { label: 'Max', value: formatExactNumber(box.max) },
    { label: 'Q3', value: formatExactNumber(box.q3) },
    { label: 'Median', value: formatExactNumber(box.median) },
    { label: 'Q1', value: formatExactNumber(box.q1) },
    { label: 'Min', value: formatExactNumber(box.min) },
  ]
}

export function describeOutliers(box: BoxStats): string | null {
  if (box.outliers.length === 0) return null
  const noun = box.outliers.length === 1 ? 'outlier' : 'outliers'
  return `${box.outliers.length} ${noun}: ${box.outliers.map((v) => formatExactNumber(v)).join(', ')}`
}

export function describeBox(box: BoxStats): string {
  const summary = boxSummaryRows(box)
    .map((row) => `${row.label} ${row.value}`)
    .join(', ')
  const outliers = describeOutliers(box)
  return `${box.category}: ${summary}${outliers ? `, ${outliers}` : ''}`
}
