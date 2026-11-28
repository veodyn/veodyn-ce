'use client'

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AXIS_LINE, AXIS_TICK, GRID } from './chart/axis-config'
import { SERIES_ANIMATION } from './chart/animation'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { formatCompactNumber } from '../../lib/chart-format'
import { ACTIVE_DOT, CHART_INITIAL_DIMENSION, LINE_MARK } from '../../lib/chart-marks'
import type { DisplayPatterns } from '../../lib/date-pattern'
import { useVizFormats } from '../../lib/viz-formats'
import { cn } from '../../lib/utils'
import type { MetricTarget, MetricThresholds } from '../../types/metric'
import {
  BAND_OPACITY,
  STATUS_FILL,
  historyScale,
  statusBands,
} from './kpi-history-scale'
import { formatMetricValue } from '../../lib/metric-value-format'
import { historySummary, readingTime, type HistoryReading } from './kpi-history-summary'

const SERIES_COLOR = resolveSeriesColor('kpi', 0)

const REFERENCE_LABEL_FONT_SIZE = 11

interface KpiHistoryChartProps {
  history: HistoryReading[]
  unit?: string | null
  target?: MetricTarget
  thresholds?: MetricThresholds
  className?: string
}

export function HistoryTooltip({
  active,
  payload,
  patterns,
  unit,
}: {
  active?: boolean
  payload?: { payload: HistoryReading }[]
  patterns: DisplayPatterns
  unit?: string | null
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="rounded-md border bg-popover px-2 py-1 text-xs shadow-md">
      <div className="font-medium tabular-nums text-popover-foreground">
        {formatMetricValue(point.value, unit)}
      </div>
      <div className="text-muted-foreground">{readingTime(point.at, patterns)}</div>
    </div>
  )
}

export function KpiHistoryChart({
  history,
  unit,
  target,
  thresholds,
  className,
}: KpiHistoryChartProps) {
  const patterns = useVizFormats()

  if (history.length === 0) {
    return (
      <p className={cn('py-4 text-center text-sm text-muted-foreground', className)}>
        No readings yet. History appears after the first evaluation.
      </p>
    )
  }

  const scale =
    target && thresholds
      ? historyScale(
          history.map((point) => point.value),
          target,
          thresholds
        )
      : undefined
  const bands = scale && target && thresholds ? statusBands(scale.domain, target, thresholds) : []

  return (
    <div
      data-testid="kpi-history-chart"
      role="img"
      aria-label={historySummary(history, patterns, unit, target)}
      className={cn('h-full w-full', className)}
    >
      <ResponsiveContainer width="100%" height="100%" initialDimension={CHART_INITIAL_DIMENSION}>
        <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          {bands.map((band) => (
            <ReferenceArea
              key={band.status}
              y1={band.from}
              y2={band.to}
              fill={STATUS_FILL[band.status]}
              fillOpacity={BAND_OPACITY}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
          <XAxis
            dataKey="at"
            {...AXIS_LINE}
            tick={AXIS_TICK}
            minTickGap={48}
            tickFormatter={(at: string) => readingTime(at, patterns)}
          />
          <YAxis
            {...AXIS_LINE}
            tick={AXIS_TICK}
            width={52}
            domain={scale?.domain ?? ['dataMin', 'dataMax']}
            ticks={scale?.ticks}
            tickFormatter={formatCompactNumber}
          />
          <Tooltip
            content={<HistoryTooltip unit={unit} patterns={patterns} />}
            cursor={{ stroke: SERIES_COLOR, strokeOpacity: 0.3, strokeWidth: 1 }}
            isAnimationActive={false}
            allowEscapeViewBox={{ y: true }}
            wrapperStyle={{ outline: 'none', zIndex: 10 }}
          />
          {thresholds && thresholds.atRisk !== target?.value && (
            <ReferenceLine
              y={thresholds.atRisk}
              stroke={STATUS_FILL['at-risk']}
              strokeDasharray="4 4"
              label={{
                value: `At risk ${formatMetricValue(thresholds.atRisk, unit)}`,
                position: 'insideTopRight',
                fontSize: REFERENCE_LABEL_FONT_SIZE,
                fill: 'var(--muted-foreground)',
              }}
            />
          )}
          {target && (
            <ReferenceLine
              y={target.value}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 4"
              label={{
                value: `Target ${formatMetricValue(target.value, unit)}`,
                position: 'insideTopRight',
                fontSize: REFERENCE_LABEL_FONT_SIZE,
                fill: 'var(--muted-foreground)',
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            stroke={SERIES_COLOR}
            dot={false}
            activeDot={ACTIVE_DOT}
            {...LINE_MARK}
            {...SERIES_ANIMATION}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
