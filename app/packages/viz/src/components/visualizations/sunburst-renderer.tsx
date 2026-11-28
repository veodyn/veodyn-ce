'use client'

import { useEffect, useMemo, useState } from 'react'
import { SunburstChart, Tooltip, useChartHeight, useChartWidth } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashSunburstOptions } from '../../services/redash/visualization-options'
import { formatLabelValue } from '../../lib/chart-format'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { FILLABLE_PANEL_HEIGHT } from '../../lib/chart-marks'
import { SERIES_ANIMATION } from './chart/animation'
import { buildSunburstModel, type SunburstNode } from './sunburst-model'

const INNER_RADIUS = 0

const RING_PADDING = 2

const SECTOR_LABEL = {
  fill: 'var(--foreground)',
  stroke: 'var(--card)',
  paintOrder: 'stroke fill',
  fontWeight: 'bold',
  fontSize: '.75rem',
  pointerEvents: 'none',
} as const

type PaintedNode = {
  name: string
  value: number
  fill?: string
  children?: PaintedNode[]
}

function paint(node: SunburstNode, fill: string): PaintedNode {
  const children = node.children?.map((child) => paint(child, fill))
  const own = node.value ?? 0
  const value = children ? children.reduce((total, child) => total + child.value, 0) + own : own
  return { name: node.name, value, fill, children }
}

function ringsOf(node: PaintedNode): number {
  if (!node.children || node.children.length === 0) return 0
  return 1 + Math.max(...node.children.map(ringsOf))
}

function outerRadiusFilling(radius: number, rings: number): number {
  if (rings < 1) return 0
  const thickness = (radius - INNER_RADIUS - (rings - 1) * RING_PADDING) / rings
  return INNER_RADIUS + (rings + 1) * thickness
}

function ReportRadius({ onMeasure }: { onMeasure: (radius: number) => void }) {
  const width = useChartWidth()
  const height = useChartHeight()
  const radius = Math.min(width ?? 0, height ?? 0) / 2

  useEffect(() => {
    onMeasure(radius)
  }, [onMeasure, radius])

  return null
}

export function SunburstTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  const entry = payload?.[0]
  if (!active || !entry) return null

  return (
    <div data-veodyn-part="tooltip" className="rounded-md border bg-card px-3 py-2 text-sm shadow-md">
      <div className="mb-1 font-medium text-card-foreground">{String(entry.name ?? '')}</div>
      <div className="font-medium tabular-nums text-card-foreground">{formatLabelValue(entry.value)}</div>
    </div>
  )
}

interface SunburstRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

export function SunburstRenderer({ visualization, data }: SunburstRendererProps) {
  const [radius, setRadius] = useState(0)

  const options = useMemo(
    () => (visualization.options ?? {}) as RedashSunburstOptions,
    [visualization.options]
  )

  const tree = useMemo(() => {
    const model = buildSunburstModel(options, data)
    const branches = model.children ?? []
    const children = branches.map((branch, index) => paint(branch, resolveSeriesColor(branch.name, index)))
    const value = children.reduce((total, child) => total + child.value, 0)
    if (children.length === 0 || value <= 0) return null
    return { name: model.name, value, children }
  }, [options, data])

  if (!tree) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">No data to display.</div>
  }

  const outerRadius = outerRadiusFilling(radius, ringsOf(tree))

  return (
    <div className="p-4" style={{ height: FILLABLE_PANEL_HEIGHT }} role="img" aria-label="Sunburst">
      <SunburstChart
        data={tree}
        responsive
        width="100%"
        height="100%"
        innerRadius={INNER_RADIUS}
        outerRadius={outerRadius > 0 ? outerRadius : undefined}
        ringPadding={RING_PADDING}
        fill="var(--muted)"
        stroke="var(--card)"
        textOptions={SECTOR_LABEL}
        {...SERIES_ANIMATION}
      >
        <ReportRadius onMeasure={setRadius} />
        <Tooltip content={<SunburstTooltip />} />
      </SunburstChart>
    </div>
  )
}
