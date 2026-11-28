'use client'

import { parseDateValue } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import {
  contextFor,
  formatDateContext,
  formatDateTick,
  granularityForStep,
  niceTimeTicks,
  smallestGap,
  startsContextPeriod,
  type TimeGranularity,
} from '../../../lib/chart-time-axis'
import { ANNOTATION_LABEL_FONT_SIZE, AXIS_TICK } from './axis-config'
import type { ResolvedChartConfig } from './resolve-config'

export const X_TIME_KEY = '__xTime'

const TARGET_TICKS = 8

const TWO_LINE_AXIS_HEIGHT = 44

export interface XAxisPlan {
  data: Record<string, unknown>[]
  props: Record<string, unknown>
  toAxisValue: (value: unknown) => string | number | undefined
}

function passThrough(value: unknown): string | number | undefined {
  if (value == null) return undefined
  return typeof value === 'number' ? value : String(value)
}

export function planXAxis(
  config: ResolvedChartConfig,
  rows: Record<string, unknown>[],
  patterns: DisplayPatterns,
  { categorical = false }: { categorical?: boolean } = {},
): XAxisPlan {
  const base = {
    dataKey: config.xCol,
    tick: { fontSize: AXIS_TICK.fontSize },
    stroke: 'var(--muted-foreground)',
    minTickGap: 24,
    interval: 'preserveStartEnd' as const,
  }

  const epochs = config.xIsDatetime ? rows.map((row) => parseDateValue(row[config.xCol])) : []
  if (epochs.length === 0 || epochs.some((epoch) => epoch == null)) {
    return { data: rows, props: base, toAxisValue: passThrough }
  }

  const values = epochs as number[]
  let min = values[0]
  let max = values[0]
  for (const value of values) {
    if (value < min) min = value
    if (value > max) max = value
  }

  const ticks = niceTimeTicks(min, max, TARGET_TICKS, smallestGap(values))
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : Math.max(max - min, 1)
  const granularity = granularityForStep(step)

  if (categorical) {
    return {
      data: rows,
      props: {
        ...base,
        tickFormatter: (value: unknown) => formatCategoryTick(value, granularity, patterns),
      },
      toAxisValue: passThrough,
    }
  }

  return {
    data: rows.map((row, i) => ({ ...row, [X_TIME_KEY]: values[i] })),
    props: {
      ...base,
      dataKey: X_TIME_KEY,
      type: 'number' as const,
      scale: 'time' as const,
      domain: ['dataMin', 'dataMax'],
      ticks,
      minTickGap: 40,
      height: contextFor(granularity) == null ? undefined : TWO_LINE_AXIS_HEIGHT,
      tick: <TimeAxisTick granularity={granularity} ticks={ticks} patterns={patterns} />,
      tickFormatter: (value: unknown) => formatCategoryTick(value, granularity, patterns),
    },
    toAxisValue: (value) => parseDateValue(value) ?? undefined,
  }
}

function formatCategoryTick(
  value: unknown,
  granularity: TimeGranularity,
  patterns: DisplayPatterns,
): string {
  const ts = parseDateValue(value)
  return ts == null ? String(value) : formatDateTick(ts, granularity, patterns)
}

interface TimeAxisTickProps {
  granularity: TimeGranularity
  patterns: DisplayPatterns
  ticks?: number[]
  x?: number
  y?: number
  index?: number
  payload?: { value?: number }
}

export function TimeAxisTick({ granularity, patterns, ticks, x = 0, y = 0, index = 0, payload }: TimeAxisTickProps) {
  const value = payload?.value
  if (typeof value !== 'number') return null

  const context = contextFor(granularity)
  const startsPeriod = context != null && startsContextPeriod(value, context)
  const nextStartsPeriod =
    context != null && ticks != null && ticks[1] != null && startsContextPeriod(ticks[1], context)
  const showsContext = context != null && (startsPeriod || (index === 0 && !nextStartsPeriod))

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={12}
        textAnchor="middle"
        fontSize={AXIS_TICK.fontSize}
        fill="var(--muted-foreground)"
      >
        {formatDateTick(value, granularity, patterns)}
      </text>
      {context != null && showsContext && (
        <text
          x={0}
          y={0}
          dy={27}
          textAnchor={index === 0 ? 'start' : 'middle'}
          fontSize={ANNOTATION_LABEL_FONT_SIZE}
          fill="var(--muted-foreground)"
          opacity={0.75}
        >
          {formatDateContext(value, context, patterns)}
        </text>
      )}
    </g>
  )
}
