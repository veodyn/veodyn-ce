'use client'

import { useMemo } from 'react'
import { useVizFormats } from '../../../lib/viz-formats'
import { resolveChartConfig } from './resolve-config'
import { buildChartData } from './transform-data'
import { LineAreaChart } from './line-area-chart'
import { BarChart } from './bar-chart'
import { PieChart } from './pie-chart'
import { ScatterChart } from './scatter-chart'
import type { ChartRendererProps } from './types'

export function ChartRenderer({ visualization, data, annotations }: ChartRendererProps) {
  const config = useMemo(() => resolveChartConfig(visualization, data), [visualization, data])
  const chartData = useMemo(() => buildChartData(data, config), [data, config])
  const patterns = useVizFormats()

  switch (config.chartType) {
    case 'pie':
      return <PieChart config={config} data={data} patterns={patterns} />
    case 'scatter':
      return <ScatterChart config={config} data={data} patterns={patterns} />
    case 'area':
      return <LineAreaChart variant="area" config={config} chartData={chartData} data={data} annotations={annotations} patterns={patterns} />
    case 'bar':
      return <BarChart config={config} chartData={chartData} data={data} patterns={patterns} />
    default:
      return <LineAreaChart variant="line" config={config} chartData={chartData} data={data} annotations={annotations} patterns={patterns} />
  }
}
