'use client'

import { useMemo } from 'react'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashBoxPlotOptions } from '../../services/redash/visualization-options'
import { formatCompactNumber } from '../../lib/chart-format'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import {
  boxSummaryRows,
  buildBoxPlotModel,
  describeBox,
  describeOutliers,
  resolveBoxPlotColumns,
  EMPTY_BOX_PLOT_MODEL,
  type BoxStats,
} from './box-plot-model'

interface BoxPlotRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

const CHART_HEIGHT = 340
const AXIS_GUTTER = 56

function BoxColumn({ box, color, pct }: { box: BoxStats; color: string; pct: (value: number) => number }) {
  const outliers = describeOutliers(box)
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            role="img"
            aria-label={describeBox(box)}
            tabIndex={0}
            className="relative flex flex-col items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ height: CHART_HEIGHT }}
          />
        }
      >
        <div
          className="absolute w-px bg-muted-foreground"
          style={{ bottom: `${pct(box.min)}%`, height: `${pct(box.max) - pct(box.min)}%` }}
        />
        <div className="absolute h-px w-3 bg-muted-foreground" style={{ bottom: `${pct(box.min)}%` }} />
        <div className="absolute h-px w-3 bg-muted-foreground" style={{ bottom: `${pct(box.max)}%` }} />
        <div
          className="absolute w-3/4 rounded-sm border"
          style={{
            bottom: `${pct(box.q1)}%`,
            height: `${Math.max(pct(box.q3) - pct(box.q1), 0.5)}%`,
            backgroundColor: color,
            opacity: 0.35,
            borderColor: color,
          }}
        />
        <div className="absolute h-0.5 w-3/4" style={{ bottom: `${pct(box.median)}%`, backgroundColor: color }} />
        {box.outliers.map((value, oi) => (
          <div
            key={oi}
            className="absolute h-1.5 w-1.5 rounded-full border"
            style={{ bottom: `${pct(value)}%`, borderColor: color, backgroundColor: 'var(--card)' }}
          />
        ))}
      </TooltipTrigger>
      <TooltipContent>
        <div className="flex flex-col gap-0.5 tabular-nums">
          <div className="font-medium">{box.category}</div>
          {boxSummaryRows(box).map((row) => (
            <div key={row.label} className="flex justify-between gap-4">
              <span>{row.label}</span>
              <span>{row.value}</span>
            </div>
          ))}
          {outliers && <div>{outliers}</div>}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}

export function BoxPlotRenderer({ visualization, data }: BoxPlotRendererProps) {
  const options = (visualization.options ?? {}) as RedashBoxPlotOptions
  const { categoryCol, valueCol } = resolveBoxPlotColumns(options, data)

  const model = useMemo(
    () => (categoryCol && valueCol ? buildBoxPlotModel(data, categoryCol, valueCol) : EMPTY_BOX_PLOT_MODEL),
    [data, categoryCol, valueCol]
  )

  if (model.boxes.length === 0) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">Box plot requires a category and a numeric value column.</div>
  }

  const range = model.domainMax - model.domainMin || 1
  const pct = (value: number) => ((value - model.domainMin) / range) * 100

  return (
    <div className="p-4">
      <div className="relative" style={{ paddingLeft: AXIS_GUTTER }}>
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: CHART_HEIGHT }}>
          <div className="absolute inset-y-0 right-0 border-b border-l border-border" style={{ left: AXIS_GUTTER }} />
          {model.ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 flex translate-y-1/2 items-center"
              style={{ bottom: `${pct(tick)}%` }}
            >
              <div
                className="shrink-0 pr-2 text-right text-xs text-muted-foreground"
                style={{ width: AXIS_GUTTER }}
              >
                {formatCompactNumber(tick)}
              </div>
              <div className="flex-1 border-t border-border/50" />
            </div>
          ))}
        </div>
        <div
          className="relative grid gap-4"
          style={{ gridTemplateColumns: `repeat(${model.boxes.length}, minmax(3rem, 1fr))` }}
        >
          {model.boxes.map((box, i) => (
            <div key={box.category} className="flex min-w-0 flex-col">
              <BoxColumn box={box} color={resolveSeriesColor(box.category, i)} pct={pct} />
              <div className="truncate pt-1 text-center text-xs text-muted-foreground">{box.category}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
