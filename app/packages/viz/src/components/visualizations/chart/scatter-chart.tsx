'use client'

import { isValidElement, useMemo } from 'react'
import {
  CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart as RechartsScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { formatCompactNumber } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import { resolveSeriesColor } from '../../../lib/chart-colors'
import { AXIS_CURSOR, CHART_INITIAL_DIMENSION } from '../../../lib/chart-marks'
import { ChartTooltip } from './chart-tooltip'
import { ChartLegend } from './chart-legend'
import { ChartFrame } from './chart-frame'
import { chartSummary } from './chart-summary'
import { SERIES_ANIMATION } from './animation'
import { scatterSeriesKey, type ResolvedChartConfig } from './resolve-config'
import { AXIS_LINE, AXIS_TICK, GRID, referenceLinesFor, yAxisPropsFor } from './axis-config'
import { planXAxis } from './x-axis-config'
import type { QueryResultData } from '../../../types/viz-data'

const BUBBLE_SIZE_RANGE = [64, 1024] as const

const BUBBLE_SIZE_DOMAIN = [0, 'dataMax'] as const

interface ScatterChartRendererProps {
  config: ResolvedChartConfig
  data: QueryResultData
  patterns: DisplayPatterns
}

export function ScatterChart({ config, data, patterns }: ScatterChartRendererProps) {
  const yCol = config.effectiveYCols[0]
  const leftAxis = yAxisPropsFor(0, config)
  const xAxis = useMemo(() => planXAxis(config, data.rows, patterns), [config, data.rows, patterns])
  const xTick = isValidElement(xAxis.props.tick) ? xAxis.props.tick : AXIS_TICK

  const seriesGroups = config.seriesCol
    ? groupBy(xAxis.data, config.seriesCol)
    : new Map([['', xAxis.data]])

  const summary = chartSummary(config, data.rows, [yCol], patterns)

  return (
    <ChartFrame
      seriesCount={seriesGroups.size}
      hasAxisBand
      summary={summary}
    >
      <ResponsiveContainer initialDimension={CHART_INITIAL_DIMENSION}>
        <RechartsScatterChart>
          <CartesianGrid {...GRID} />
          <XAxis {...xAxis.props} {...AXIS_LINE} tick={xTick} />
          <YAxis
            dataKey={yCol}
            {...AXIS_LINE}
            tick={AXIS_TICK}
            scale={leftAxis.scale}
            domain={leftAxis.domain}
            niceTicks={leftAxis.niceTicks}
            tickFormatter={formatCompactNumber}
          />
          {config.sizeCol != null && (
            <ZAxis
              dataKey={config.sizeCol}
              type="number"
              domain={BUBBLE_SIZE_DOMAIN}
              range={BUBBLE_SIZE_RANGE}
            />
          )}
          <Tooltip
            cursor={AXIS_CURSOR}
            content={<ChartTooltip xIsDatetime={config.xIsDatetime} xHasTime={config.xHasTime} patterns={patterns} />}
          />
          {seriesGroups.size >= 2 && <Legend content={<ChartLegend />} />}
          {referenceLinesFor(config).map((line, i) => (
            <ReferenceLine
              key={i}
              y={line.axis === 'x' ? undefined : line.value}
              x={line.axis === 'x' ? xAxis.toAxisValue(line.value) : undefined}
              label={line.label}
              stroke={line.color ?? 'var(--muted-foreground)'}
              strokeDasharray="4 4"
            />
          ))}
          {Array.from(seriesGroups.entries()).map(([name, rows], i) => (
            <Scatter
              key={name || 'default'}
              name={name || undefined}
              data={rows}
              fill={resolveSeriesColor(name || config.xCol, i, { seriesOptions: config.seriesOptions })}
              {...SERIES_ANIMATION}
            />
          ))}
        </RechartsScatterChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

function groupBy(rows: Record<string, unknown>[], key: string): Map<string, Record<string, unknown>[]> {
  const groups = new Map<string, Record<string, unknown>[]>()
  for (const row of rows) {
    const groupKey = scatterSeriesKey(row[key])
    const bucket = groups.get(groupKey) ?? []
    bucket.push(row)
    groups.set(groupKey, bucket)
  }
  return groups
}
