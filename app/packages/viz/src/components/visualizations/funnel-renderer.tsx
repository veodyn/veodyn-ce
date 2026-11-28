'use client'

import { useMemo } from 'react'
import { Cell, Funnel, FunnelChart, LabelList, ResponsiveContainer, Text, Tooltip, Trapezoid } from 'recharts'
import type { FunnelTrapezoidItem, LabelProps, TooltipContentProps } from 'recharts'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { CHART_INITIAL_DIMENSION, FILLABLE_PANEL_HEIGHT, STACK_SEGMENT_GAP } from '../../lib/chart-marks'
import { SERIES_ANIMATION } from './chart/animation'

interface FunnelStep {
  label: string
  value: number
  valueLabel: string
  shareLabel: string
}

const NAME_GUTTER = 150
const VALUE_GUTTER = 104
const LABEL_GAP = 8
const LABEL_FONT_SIZE = 12
const HALF_LINE = 7
const HAIRLINE_WIDTH = 2
const CHART_MARGIN = { top: 8, right: VALUE_GUTTER, bottom: 8, left: NAME_GUTTER }

function columnLabel(
  { viewBox, parentViewBox, value }: LabelProps,
  align: 'start' | 'end',
  dy: number,
  ink: string,
  gutter: number,
) {
  if (!viewBox || !('height' in viewBox)) return null
  if (!parentViewBox || !('width' in parentViewBox)) return null

  const y = viewBox.y + viewBox.height / 2 + dy
  const x = align === 'end' ? parentViewBox.x - LABEL_GAP : parentViewBox.x + parentViewBox.width + LABEL_GAP
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  if (value == null || value === '') return null

  return (
    <Text
      x={x}
      y={y}
      dy="0.35em"
      textAnchor={align}
      fontSize={LABEL_FONT_SIZE}
      fill={ink}
      width={gutter - LABEL_GAP}
      maxLines={1}
    >
      {value}
    </Text>
  )
}

function StepNameLabel(props: LabelProps) {
  return columnLabel(props, 'end', 0, 'var(--muted-foreground)', NAME_GUTTER)
}

function StepValueLabel(props: LabelProps) {
  return columnLabel(props, 'start', -HALF_LINE, 'var(--foreground)', VALUE_GUTTER)
}

function StepShareLabel(props: LabelProps) {
  return columnLabel(props, 'start', HALF_LINE, 'var(--muted-foreground)', VALUE_GUTTER)
}

function StepTrapezoid(props: FunnelTrapezoidItem) {
  const upperWidth = Math.max(props.upperWidth, HAIRLINE_WIDTH)
  const lowerWidth = Math.max(props.lowerWidth, HAIRLINE_WIDTH)
  return (
    <Trapezoid
      {...props}
      x={props.x - (upperWidth - props.upperWidth) / 2}
      upperWidth={upperWidth}
      lowerWidth={lowerWidth}
    />
  )
}

export function FunnelTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  const step = payload?.[0]?.payload as FunnelStep | undefined
  if (!active || !step) return null

  return (
    <div data-veodyn-part="tooltip" className="rounded-md border bg-card px-3 py-2 text-sm shadow-md">
      <div className="mb-1 font-medium text-card-foreground">{step.label}</div>
      <div className="font-medium tabular-nums text-card-foreground">
        {step.valueLabel} <span className="text-muted-foreground">({step.shareLabel})</span>
      </div>
    </div>
  )
}

interface FunnelRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

export function FunnelRenderer({ visualization, data }: FunnelRendererProps) {
  const options = visualization.options as Record<string, unknown>
  const stepColumn = (options.stepColumn as string) || data.columns[0]?.name || ''
  const valueColumn = (options.valueColumn as string) || data.columns[1]?.name || ''
  const sortOrder = (options.sortOrder as string) || 'desc'

  const steps = useMemo<FunnelStep[]>(() => {
    if (!stepColumn || !valueColumn) return []
    const items = data.rows.map((row) => ({
      label: String(row[stepColumn] ?? ''),
      value: Number(row[valueColumn]) || 0,
    }))
    items.sort((a, b) => sortOrder === 'desc' ? b.value - a.value : a.value - b.value)
    const first = items[0]?.value ?? 0
    return items.map((item) => ({
      ...item,
      valueLabel: item.value.toLocaleString(),
      shareLabel: `${first > 0 ? ((item.value / first) * 100).toFixed(1) : '0'}%`,
    }))
  }, [data.rows, stepColumn, valueColumn, sortOrder])

  if (steps.length === 0) {
    return (
      <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">
        Configure step and value columns to display funnel.
      </div>
    )
  }

  const largest = Math.max(...steps.map((step) => step.value))
  if (largest <= 0) {
    return (
      <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">
        No step has a value above zero, so there is no funnel to draw.
      </div>
    )
  }

  return (
    <div className="p-4" style={{ height: FILLABLE_PANEL_HEIGHT }}>
      <ResponsiveContainer initialDimension={CHART_INITIAL_DIMENSION}>
        <FunnelChart margin={CHART_MARGIN}>
          <Tooltip content={<FunnelTooltip />} />
          <Funnel
            data={steps}
            dataKey="value"
            nameKey="label"
            fill={resolveSeriesColor(steps[0].label, 0)}
            lastShapeType="rectangle"
            shape={StepTrapezoid}
            {...STACK_SEGMENT_GAP}
            {...SERIES_ANIMATION}
          >
            {steps.map((step, i) => (
              <Cell key={i} fill={resolveSeriesColor(step.label, i)} />
            ))}
            <LabelList dataKey="label" content={StepNameLabel} />
            <LabelList dataKey="valueLabel" content={StepValueLabel} />
            <LabelList dataKey="shareLabel" content={StepShareLabel} />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    </div>
  )
}
