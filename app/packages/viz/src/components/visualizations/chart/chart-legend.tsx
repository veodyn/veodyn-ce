'use client'

import type { DefaultLegendContentProps } from 'recharts'

export function ChartLegend({ payload }: Pick<Partial<DefaultLegendContentProps>, 'payload'>) {
  if (!payload?.length) return null

  return (
    <ul
      data-veodyn-part="legend"
      aria-label="Chart legend"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pt-2"
    >
      {payload.map((entry) => (
        <li key={String(entry.value)} data-veodyn-part="legend-item" className="flex items-center gap-1.5">
          <span
            data-slot="legend-swatch"
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-xs text-muted-foreground">{String(entry.value)}</span>
        </li>
      ))}
    </ul>
  )
}
