import type { MockVisualization, QueryResultData } from '@/lib/mock-data'
import { resolveChartConfig } from '@veodyn/viz/components/visualizations/chart/resolve-config'

export function widgetXValues(
  visualization: MockVisualization,
  data: QueryResultData
): { xValues: unknown[]; xIsDatetime: boolean } {
  const { xCol, xIsDatetime } = resolveChartConfig(visualization, data)
  return { xValues: data.rows.map((row) => row[xCol]), xIsDatetime }
}
