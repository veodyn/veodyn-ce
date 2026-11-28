import { detectDateColumn } from '../../../lib/chart-format'
import type { MockVisualization, QueryResultData } from '../../../types/viz-data'
import type { RedashAxisOptions, RedashChartOptions, RedashReferenceLine, RedashSeriesOptions } from '../../../services/redash/visualization-options'
import { type ChartShape, resolveChartShape } from './chart-shape'

export interface ResolvedChartConfig {
  chartType: ChartShape
  xCol: string
  yRightCols: string[]
  seriesCol?: string
  sizeCol?: string
  effectiveYCols: string[]
  indexed: boolean
  stacking: 'stack' | 'percent' | 'disabled'
  xIsDatetime: boolean
  xHasTime: boolean
  swappedAxes: boolean
  reverseX: boolean
  showDataLabels: boolean
  donut: boolean
  seriesOptions: Record<string, RedashSeriesOptions>
  yAxis: RedashAxisOptions[]
  referenceLines: RedashReferenceLine[]
}

const NUMERIC_TYPES = new Set(['integer', 'float', 'decimal'])
const DATE_TYPES = new Set(['date', 'datetime'])

export function inferYColumns(data: QueryResultData, xCol: string, seriesCol?: string): string[] {
  return data.columns
    .filter((c) => c.name !== xCol && c.name !== seriesCol && NUMERIC_TYPES.has(c.type))
    .map((c) => c.name)
}

export function inferXColumn(data: QueryResultData): string {
  const first = data.columns[0]
  if (first == null) return ''
  if (inferYColumns(data, first.name).length > 0) return first.name
  return data.columns.find((c) => !NUMERIC_TYPES.has(c.type))?.name ?? first.name
}

export function inferChartColumnMapping(data: QueryResultData): Record<string, 'x' | 'y'> {
  const xCol = inferXColumn(data)
  const yCols = inferYColumns(data, xCol)
  if (xCol === '' || yCols.length === 0) return {}
  return { [xCol]: 'x', ...Object.fromEntries(yCols.map((c) => [c, 'y' as const])) }
}

export function effectiveIndexed(options: RedashChartOptions): boolean {
  const chartType = resolveChartShape(options.globalSeriesType)
  const columnMapping = options.columnMapping || {}
  const yRightCols = Object.entries(columnMapping).filter(([, v]) => v === 'yRight').map(([k]) => k)
  const stacking = options.series?.stacking ?? (options.stacking === 'stack' ? 'stack' : 'disabled')

  const hadRightAxisSignal =
    Object.values(options.seriesOptions ?? {}).some((s) => s.yAxis === 1) || yRightCols.length > 0
  const wantsIndexed = typeof options.indexed === 'boolean' ? options.indexed : hadRightAxisSignal

  return chartType !== 'scatter' && chartType !== 'pie' && wantsIndexed && stacking === 'disabled'
}

function sizesAsArea(column: string, data: QueryResultData): boolean {
  if (!data.columns.some((c) => c.name === column)) return false
  return !data.rows.some((row) => Number(row[column]) < 0)
}

export function resolveChartConfig(visualization: MockVisualization, data: QueryResultData): ResolvedChartConfig {
  const options = (visualization.options ?? {}) as RedashChartOptions
  const chartType = resolveChartShape(options.globalSeriesType)
  const columnMapping = options.columnMapping || {}

  const xCol = Object.entries(columnMapping).find(([, v]) => v === 'x')?.[0] || inferXColumn(data)
  const yCols = Object.entries(columnMapping).filter(([, v]) => v === 'y').map(([k]) => k)
  const yRightCols = Object.entries(columnMapping).filter(([, v]) => v === 'yRight').map(([k]) => k)
  const seriesCol = Object.entries(columnMapping).find(([, v]) => v === 'series')?.[0]
  const mappedSizeCol = Object.entries(columnMapping).find(([, v]) => v === 'size')?.[0]
  const sizeCol =
    mappedSizeCol != null && sizesAsArea(mappedSizeCol, data) ? mappedSizeCol : undefined

  const effectiveYCols =
    yCols.length > 0
      ? yCols
      : inferYColumns(data, xCol, seriesCol).filter(
          (name) => !yRightCols.includes(name) && name !== mappedSizeCol
        )

  const stacking: ResolvedChartConfig['stacking'] =
    options.series?.stacking ?? (options.stacking === 'stack' ? 'stack' : 'disabled')

  const xColumnType = data.columns.find((c) => c.name === xCol)?.type
  const declaredDate = xColumnType != null && DATE_TYPES.has(xColumnType)
  const detected = declaredDate ? null : detectDateColumn(data.rows.map((row) => row[xCol]))
  const xIsDatetime = options.xAxis?.type === 'datetime' || declaredDate || (detected?.isDate ?? false)
  const xHasTime =
    options.xAxis?.type === 'datetime' || xColumnType === 'datetime' || (detected?.hasTime ?? false)

  const indexed = effectiveIndexed(options)

  return {
    chartType,
    xCol,
    yRightCols,
    seriesCol,
    sizeCol,
    effectiveYCols,
    indexed,
    stacking,
    xIsDatetime,
    xHasTime,
    swappedAxes: options.swappedAxes ?? false,
    reverseX: options.reverseX ?? false,
    showDataLabels: options.showDataLabels ?? false,
    donut: options.donut ?? false,
    seriesOptions: options.seriesOptions ?? {},
    yAxis: options.yAxis ?? [],
    referenceLines: options.referenceLines ?? [],
  }
}

export function seriesNamesFor(config: ResolvedChartConfig, data: QueryResultData): string[] {
  const seriesCol = config.seriesCol
  return seriesCol
    ? [...new Set(data.rows.map((r) => String(r[seriesCol])))]
    : config.effectiveYCols
}

export const UNGROUPED_SERIES_LABEL = 'Ungrouped'

export function scatterSeriesKey(value: unknown): string {
  return value == null || value === '' ? UNGROUPED_SERIES_LABEL : String(value)
}

export function rightAxisSeriesNamesFor(config: ResolvedChartConfig, data: QueryResultData): string[] {
  if (!config.seriesCol) return config.yRightCols
  const seriesValues = seriesNamesFor(config, data)
  return config.yRightCols.flatMap((col) => seriesValues.map((series) => rightAxisSeriesKey(col, series)))
}

export function rightAxisSeriesKey(yRightCol: string, seriesValue: string): string {
  return `${yRightCol} (${seriesValue})`
}

export function curveTypeFor(name: string, config: ResolvedChartConfig, fallback: 'linear' | 'monotone' | 'step' | 'natural') {
  return config.seriesOptions[name]?.curve ?? fallback
}
