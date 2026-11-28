'use client'

import type { ReactNode } from 'react'
import { CHART_FILL_VAR } from '../../../lib/chart-marks'

export const PLOT_MIN_HEIGHT = 320
export const AXIS_BAND_HEIGHT = 32
export const LEGEND_ROW_HEIGHT = 24
export const LEGEND_ITEMS_PER_ROW = 4
export const FRAME_PADDING = 32

interface ChartFrameSize {
  seriesCount: number
  hasAxisBand?: boolean
}

export { CHART_FILL_VAR } from '../../../lib/chart-marks'

export function chartFrameHeight({ seriesCount, hasAxisBand = false }: ChartFrameSize): number {
  const legendRows = seriesCount >= 2 ? Math.ceil(seriesCount / LEGEND_ITEMS_PER_ROW) : 0
  return (
    PLOT_MIN_HEIGHT +
    (hasAxisBand ? AXIS_BAND_HEIGHT : 0) +
    legendRows * LEGEND_ROW_HEIGHT +
    FRAME_PADDING
  )
}

interface ChartFrameProps extends ChartFrameSize {
  children: ReactNode
  summary?: string
}

export function ChartFrame({ seriesCount, hasAxisBand, summary, children }: ChartFrameProps) {
  const plotProps = summary ? { role: 'img' as const, 'aria-label': summary } : {}

  return (
    <div
      data-testid="chart-frame"
      data-veodyn-part="chart"
      className="flex max-h-full flex-col gap-2 p-4"
      style={{
        height: `var(${CHART_FILL_VAR}, ${chartFrameHeight({ seriesCount, hasAxisBand })}px)`,
      }}
    >
      <div {...plotProps} className="min-h-0 flex-1">
        {children}
      </div>
    </div>
  )
}
