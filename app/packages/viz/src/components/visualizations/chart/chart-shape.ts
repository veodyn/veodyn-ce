import type { RedashChartOptions } from '../../../services/redash/visualization-options'

export type ChartShape = 'line' | 'bar' | 'area' | 'pie' | 'scatter'

const SHAPE_BY_STORED_TYPE: Record<string, ChartShape> = {
  line: 'line',
  area: 'area',
  pie: 'pie',
  scatter: 'scatter',
  bar: 'bar',
  column: 'bar',
  bubble: 'scatter',
}

const DEFERRED_SHAPES: Record<string, string> = {
  box: 'This chart is stored as a box plot, which is not drawn as a chart shape here. Use the Box Plot visualization type instead.',
  heatmap:
    'This chart is stored as a heatmap, which is not drawn as a chart shape here. Use the Heatmap visualization type instead.',
}

export function resolveChartShape(storedType: string | undefined): ChartShape {
  if (storedType == null || storedType === '') return 'line'
  return SHAPE_BY_STORED_TYPE[storedType] ?? 'line'
}

export function chartShapeProblems(options: RedashChartOptions): string[] {
  const stored: string | undefined = options.globalSeriesType
  if (stored == null || stored === '') return []
  const deferred = DEFERRED_SHAPES[stored]
  if (deferred != null) return [deferred]
  if (SHAPE_BY_STORED_TYPE[stored] == null) {
    return [`"${stored}" is not a chart type this app can draw, so it is drawn as a line.`]
  }
  return []
}
