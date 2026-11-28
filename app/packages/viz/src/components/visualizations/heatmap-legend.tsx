'use client'

import { getSequentialScale } from '../../lib/chart-colors'
import { formatCompactNumber } from '../../lib/chart-format'

interface HeatmapLegendProps {
  min: number
  max: number
  valueLabel: string
  clipped: boolean
}

const GRADIENT_SAMPLES = 10

export function HeatmapLegend({ min, max, valueLabel, clipped }: HeatmapLegendProps) {
  const colorFor = getSequentialScale(min, max)
  const stops = Array.from({ length: GRADIENT_SAMPLES + 1 }, (_, i) =>
    colorFor(min + ((max - min) * i) / GRADIENT_SAMPLES)
  )

  return (
    <div data-veodyn-part="legend" className="flex items-center gap-2 px-4 pt-3 pb-3 text-xs text-muted-foreground">
      <span className="truncate" title={valueLabel}>
        {valueLabel}
      </span>
      <span className="tabular-nums">{formatCompactNumber(min)}</span>
      <div
        aria-hidden="true"
        data-testid="heatmap-legend-gradient"
        className="h-2 flex-1 rounded-full"
        style={{ backgroundImage: `linear-gradient(to right, ${stops.join(', ')})` }}
      />
      <span className="tabular-nums">{formatCompactNumber(max)}</span>
      {clipped && (
        <span
          className="shrink-0 text-muted-foreground/80"
          title="Colour scale clipped to the 2nd-98th percentile. Values beyond the ends still render, clamped to the endpoint colour."
        >
          (clipped)
        </span>
      )}
    </div>
  )
}
