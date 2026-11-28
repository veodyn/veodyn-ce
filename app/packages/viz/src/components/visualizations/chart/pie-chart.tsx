'use client'

import { Cell, Legend, Pie, PieChart as RechartsPieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CHART_INITIAL_DIMENSION } from '../../../lib/chart-marks'
import { formatCompactNumber } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import { resolveSeriesColor } from '../../../lib/chart-colors'
import { ChartTooltip } from './chart-tooltip'
import { ChartLegend } from './chart-legend'
import { ChartFrame } from './chart-frame'
import { chartSummary } from './chart-summary'
import { SERIES_ANIMATION } from './animation'
import type { ResolvedChartConfig } from './resolve-config'
import type { QueryResultData } from '../../../types/viz-data'

const OUTER_RADIUS_PCT = 80
const LABELLED_OUTER_RADIUS_PCT = 68
const DONUT_HOLE_RATIO = 80 / 150

interface PieChartRendererProps {
  config: ResolvedChartConfig
  data: QueryResultData
  patterns: DisplayPatterns
}

export function PieChart({ config, data, patterns }: PieChartRendererProps) {
  const valueCol = config.effectiveYCols[0]

  const summary = chartSummary(config, data.rows, [valueCol], patterns)

  const outerPct = config.showDataLabels ? LABELLED_OUTER_RADIUS_PCT : OUTER_RADIUS_PCT

  return (
    <ChartFrame
      seriesCount={data.rows.length}
      summary={summary}
    >
      <ResponsiveContainer initialDimension={CHART_INITIAL_DIMENSION}>
        <RechartsPieChart>
          <Pie
            data={data.rows}
            dataKey={valueCol}
            nameKey={config.xCol}
            cx="50%"
            cy="50%"
            innerRadius={config.donut ? `${Math.round(outerPct * DONUT_HOLE_RATIO)}%` : 0}
            outerRadius={`${outerPct}%`}
            label={config.showDataLabels ? ({ value }) => formatCompactNumber(Number(value)) : undefined}
            {...SERIES_ANIMATION}
          >
            {data.rows.map((_, i) => (
              <Cell
                key={i}
                fill={resolveSeriesColor(String(data.rows[i][config.xCol]), i, { seriesOptions: config.seriesOptions })}
              />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip patterns={patterns} />} />
          {data.rows.length >= 2 && <Legend content={<ChartLegend />} />}
        </RechartsPieChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}
