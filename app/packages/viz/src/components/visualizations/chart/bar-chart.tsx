'use client'

import { useMemo } from 'react'
import {
  Bar, BarChart as RechartsBarChart, CartesianGrid, LabelList, Legend,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { formatCompactNumber, formatLabelValue } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import { resolveSeriesColor } from '../../../lib/chart-colors'
import { BAND_CURSOR, BAR_GAP, CHART_INITIAL_DIMENSION, MAX_BAR_SIZE, STACK_SEGMENT_GAP, barRadius, hasNegativeValue } from '../../../lib/chart-marks'
import { ChartTooltip } from './chart-tooltip'
import { ChartLegend } from './chart-legend'
import { ChartFrame } from './chart-frame'
import { chartSummary } from './chart-summary'
import { SERIES_ANIMATION } from './animation'
import { rightAxisSeriesNamesFor, seriesNamesFor, type ResolvedChartConfig } from './resolve-config'
import { AXIS_LINE, AXIS_TICK, BASELINE_VALUE_DOMAIN, GRID, indexedXAxisLabel, indexedYAxisLabel, referenceLinesFor, yAxisPropsFor } from './axis-config'
import { planXAxis } from './x-axis-config'
import type { QueryResultData } from '../../../types/viz-data'

interface BarChartRendererProps {
  config: ResolvedChartConfig
  chartData: Record<string, unknown>[]
  data: QueryResultData
  patterns: DisplayPatterns
}

export function BarChart({ config, chartData, data, patterns }: BarChartRendererProps) {
  const seriesNames = seriesNamesFor(config, data)
  const leftAxis = yAxisPropsFor(0, config)
  const stackId = config.stacking !== 'disabled' ? 'stack' : undefined
  const isPercent = config.stacking === 'percent'
  const valueFormatter = isPercent ? (v: number) => `${formatCompactNumber(v)}%` : formatCompactNumber
  const layout = config.swappedAxes ? 'vertical' : 'horizontal'
  const xAxis = useMemo(
    () => planXAxis(config, chartData, patterns, { categorical: true }),
    [config, chartData, patterns],
  )
  const rightAxisSeriesNames = rightAxisSeriesNamesFor(config, data)
  const legendSeriesCount = seriesNames.length + (layout === 'horizontal' ? rightAxisSeriesNames.length : 0)
  const summarySeriesNames = layout === 'horizontal' ? [...seriesNames, ...rightAxisSeriesNames] : seriesNames
  const summary = chartSummary(config, chartData, summarySeriesNames, patterns)
  const hasNegative = useMemo(
    () => hasNegativeValue(chartData, summarySeriesNames),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chartData, JSON.stringify(summarySeriesNames)]
  )
  const stackGap = stackId ? STACK_SEGMENT_GAP : undefined

  return (
    <ChartFrame
      seriesCount={legendSeriesCount}
      hasAxisBand
      summary={summary}
    >
      <ResponsiveContainer initialDimension={CHART_INITIAL_DIMENSION}>
        <RechartsBarChart data={xAxis.data} layout={layout} barGap={BAR_GAP} maxBarSize={MAX_BAR_SIZE}>
          <CartesianGrid {...GRID} />
          {layout === 'vertical' ? (
            <>
              <XAxis
                type="number"
                domain={BASELINE_VALUE_DOMAIN}
                niceTicks="none"
                {...AXIS_LINE}
                tick={AXIS_TICK}
                tickFormatter={valueFormatter}
                label={config.indexed ? indexedXAxisLabel() : undefined}
              />
              <YAxis
                type="category"
                dataKey={config.xCol}
                {...AXIS_LINE}
                tick={AXIS_TICK}
                width={100}
              />
            </>
          ) : (
            <>
              <XAxis {...xAxis.props} {...AXIS_LINE} tick={AXIS_TICK} />
              <YAxis
                {...AXIS_LINE}
                tick={AXIS_TICK}
                scale={isPercent ? 'linear' : leftAxis.scale}
                domain={isPercent ? [0, 100] : leftAxis.domain}
                niceTicks={leftAxis.niceTicks}
                tickFormatter={valueFormatter}
                label={config.indexed ? indexedYAxisLabel() : undefined}
              />
            </>
          )}
          <Tooltip
            cursor={BAND_CURSOR}
            content={<ChartTooltip xIsDatetime={config.xIsDatetime} xHasTime={config.xHasTime} patterns={patterns} valueFormatter={valueFormatter} />}
          />
          {legendSeriesCount >= 2 && <Legend content={<ChartLegend />} />}
          {layout === 'horizontal' && referenceLinesFor(config).map((line, i) => (
            <ReferenceLine
              key={i}
              y={line.axis === 'x' ? undefined : line.value}
              x={line.axis === 'x' ? line.value : undefined}
              label={line.label}
              stroke={line.color ?? 'var(--muted-foreground)'}
              strokeDasharray="4 4"
            />
          ))}
          {seriesNames.map((name, i) => (
            <Bar
              key={name}
              dataKey={name}
              name={config.seriesOptions[name]?.name ?? name}
              fill={resolveSeriesColor(name, i, { seriesOptions: config.seriesOptions })}
              stackId={stackId}
              radius={barRadius({ layout, isDataEnd: stackId == null || i === seriesNames.length - 1, hasNegative })}
              {...stackGap}
              {...SERIES_ANIMATION}
            >
              {config.showDataLabels && (
                <LabelList
                  position={layout === 'vertical' ? 'right' : 'top'}
                  formatter={(value) => (typeof value === 'number' ? valueFormatter(value) : formatLabelValue(value))}
                />
              )}
            </Bar>
          ))}
          {layout === 'horizontal' && rightAxisSeriesNames.map((name, i) => (
            <Bar
              key={name}
              dataKey={name}
              name={config.seriesOptions[name]?.name ?? name}
              fill={resolveSeriesColor(name, seriesNames.length + i, { seriesOptions: config.seriesOptions })}
              radius={barRadius({ layout, isDataEnd: true, hasNegative })}
              {...SERIES_ANIMATION}
            />
          ))}
        </RechartsBarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}
