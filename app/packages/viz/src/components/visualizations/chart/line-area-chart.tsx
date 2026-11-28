'use client'

import { isValidElement, useMemo } from 'react'
import {
  Area, Bar, CartesianGrid, ComposedChart, Legend, Line, LabelList,
  ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { formatCompactNumber, formatLabelValue } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import { resolveSeriesColor } from '../../../lib/chart-colors'
import { ACTIVE_DOT, AREA_FILL_OPACITY, AXIS_CURSOR, CHART_INITIAL_DIMENSION, LINE_MARK } from '../../../lib/chart-marks'
import { ChartTooltip } from './chart-tooltip'
import { ChartLegend } from './chart-legend'
import { ChartFrame } from './chart-frame'
import { chartSummary } from './chart-summary'
import { downsampleRows } from './downsample'
import { SERIES_ANIMATION } from './animation'
import { curveTypeFor, rightAxisSeriesNamesFor, seriesNamesFor, type ResolvedChartConfig } from './resolve-config'
import { ANNOTATION_LABEL_FONT_SIZE, AXIS_LINE, AXIS_TICK, GRID, indexedYAxisLabel, referenceLinesFor, yAxisPropsFor } from './axis-config'
import { planXAxis } from './x-axis-config'
import type { QueryResultData } from '../../../types/viz-data'
import type { PlacedAnnotation } from '../../../lib/annotation-overlay'

const ANNOTATION_LABEL_MAX = 28
const ANNOTATION_LABEL_ROWS = 3

export function annotationLabel(text: string, index: number) {
  return {
    value:
      text.length > ANNOTATION_LABEL_MAX ? `${text.slice(0, ANNOTATION_LABEL_MAX - 1)}…` : text,
    position: 'insideTopLeft' as const,
    offset: 8 + (index % ANNOTATION_LABEL_ROWS) * 16,
    fill: 'var(--muted-foreground)',
    fontSize: ANNOTATION_LABEL_FONT_SIZE,
  }
}


interface LineAreaChartProps {
  variant: 'line' | 'area'
  config: ResolvedChartConfig
  chartData: Record<string, unknown>[]
  data: QueryResultData
  annotations?: PlacedAnnotation[]
  patterns: DisplayPatterns
}

export function LineAreaChart({ variant, config, chartData, data, annotations, patterns }: LineAreaChartProps) {
  const seriesNames = seriesNamesFor(config, data)
  const rightAxisSeriesNames = rightAxisSeriesNamesFor(config, data)
  const legendSeriesCount = seriesNames.length + rightAxisSeriesNames.length
  const summarySeriesNames = [...seriesNames, ...rightAxisSeriesNames]
  const plotted = useMemo(
    () => downsampleRows(chartData, summarySeriesNames),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chartData, summarySeriesNames.join('\u0000')]
  )
  const summary = chartSummary(config, chartData, summarySeriesNames, patterns)
  const leftAxis = yAxisPropsFor(0, config)
  const stackId = config.stacking !== 'disabled' ? 'stack' : undefined
  const xAxis = useMemo(() => planXAxis(config, plotted, patterns), [config, plotted, patterns])
  const xTick = isValidElement(xAxis.props.tick) ? xAxis.props.tick : AXIS_TICK

  return (
    <ChartFrame
      seriesCount={legendSeriesCount}
      hasAxisBand
      summary={summary}
    >
      <ResponsiveContainer initialDimension={CHART_INITIAL_DIMENSION}>
        <ComposedChart data={xAxis.data}>
          <CartesianGrid {...GRID} />
          <XAxis {...xAxis.props} {...AXIS_LINE} tick={xTick} />
          <YAxis
            {...AXIS_LINE}
            tick={AXIS_TICK}
            scale={leftAxis.scale}
            domain={leftAxis.domain}
            niceTicks={leftAxis.niceTicks}
            tickFormatter={formatCompactNumber}
            label={config.indexed ? indexedYAxisLabel() : undefined}
          />
          <Tooltip
            cursor={AXIS_CURSOR}
            content={<ChartTooltip xIsDatetime={config.xIsDatetime} xHasTime={config.xHasTime} patterns={patterns} />}
          />
          {legendSeriesCount >= 2 && <Legend content={<ChartLegend />} />}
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
          {annotations?.map((annotation, i) =>
            annotation.x2 == null ? (
              <ReferenceLine
                key={`anno-${annotation.id}`}
                x={xAxis.toAxisValue(annotation.x)}
                stroke="var(--primary)"
                strokeDasharray="2 2"
                label={annotationLabel(annotation.label, i)}
              />
            ) : (
              <ReferenceArea
                key={`anno-${annotation.id}`}
                x1={xAxis.toAxisValue(annotation.x)}
                x2={xAxis.toAxisValue(annotation.x2)}
                fill="var(--primary)"
                fillOpacity={0.08}
                label={annotationLabel(annotation.label, i)}
              />
            ),
          )}
          {seriesNames.map((name, i) => {
            const seriesType = config.seriesOptions[name]?.type ?? variant
            const color = resolveSeriesColor(name, i, { seriesOptions: config.seriesOptions })
            const curve = curveTypeFor(name, config, 'monotone')
            if (seriesType === 'column' || seriesType === 'bar') {
              return (
                <Bar
                  key={name}
                  dataKey={name}
                  name={config.seriesOptions[name]?.name ?? name}
                  fill={color}
                  stackId={stackId}
                  {...SERIES_ANIMATION}
                >
                  {config.showDataLabels && <LabelList position="top" formatter={formatLabelValue} />}
                </Bar>
              )
            }
            if (seriesType === 'area') {
              return (
                <Area
                  key={name}
                  type={curve}
                  dataKey={name}
                  name={config.seriesOptions[name]?.name ?? name}
                  fill={color}
                  stroke={color}
                  fillOpacity={AREA_FILL_OPACITY}
                  stackId={stackId}
                  activeDot={ACTIVE_DOT}
                  {...LINE_MARK}
                  {...SERIES_ANIMATION}
                >
                  {config.showDataLabels && <LabelList position="top" formatter={formatLabelValue} />}
                </Area>
              )
            }
            return (
              <Line
                key={name}
                type={curve}
                dataKey={name}
                name={config.seriesOptions[name]?.name ?? name}
                stroke={color}
                dot={false}
                activeDot={ACTIVE_DOT}
                {...LINE_MARK}
                {...SERIES_ANIMATION}
              >
                {config.showDataLabels && <LabelList position="top" formatter={formatLabelValue} />}
              </Line>
            )
          })}
          {rightAxisSeriesNames.map((name, i) => {
            const color = resolveSeriesColor(name, seriesNames.length + i, { seriesOptions: config.seriesOptions })
            const seriesType = config.seriesOptions[name]?.type
            const curve = curveTypeFor(name, config, 'monotone')
            if (seriesType === 'column' || seriesType === 'bar') {
              return (
                <Bar
                  key={name}
                  dataKey={name}
                  name={config.seriesOptions[name]?.name ?? name}
                  fill={color}
                  stackId={stackId}
                  {...SERIES_ANIMATION}
                />
              )
            }
            if (seriesType === 'area') {
              return (
                <Area
                  key={name}
                  type={curve}
                  dataKey={name}
                  name={config.seriesOptions[name]?.name ?? name}
                  fill={color}
                  stroke={color}
                  fillOpacity={AREA_FILL_OPACITY}
                  stackId={stackId}
                  activeDot={ACTIVE_DOT}
                  {...LINE_MARK}
                  {...SERIES_ANIMATION}
                />
              )
            }
            return (
              <Line
                key={name}
                type={curve}
                dataKey={name}
                name={config.seriesOptions[name]?.name ?? name}
                stroke={color}
                dot={false}
                activeDot={ACTIVE_DOT}
                {...LINE_MARK}
                {...SERIES_ANIMATION}
              />
            )
          })}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}
