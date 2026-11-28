'use client'

import { useMemo } from 'react'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashCohortOptions } from '../../services/redash/visualization-options'
import { formatCompactNumber } from '../../lib/chart-format'
import { getSequentialScale } from '../../lib/chart-colors'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { buildCohortModel } from './cohort-model'

interface CohortRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

const colorForPct = getSequentialScale(0, 100)

function describeCohortCell(key: string, stage: number, value: number | null, pct: number | null): string {
  if (pct == null || value == null) return `${key} / period ${stage}: no data`
  return `${key} / period ${stage}: ${value} (${Math.round(pct)}%)`
}

export function CohortRenderer({ visualization, data }: CohortRendererProps) {
  const options = useMemo(() => (visualization.options ?? {}) as RedashCohortOptions, [visualization.options])
  const model = useMemo(() => buildCohortModel(options, data), [options, data])

  if (model.rows.length === 0) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">Cohort requires cohort, period, and value columns.</div>
  }

  return (
    <div className="p-4 overflow-auto">
      <div
        className="grid gap-0.5"
        style={{ gridTemplateColumns: `auto auto repeat(${model.stages.length}, minmax(2.5rem, 1fr))` }}
      >
        <div className="text-xs text-muted-foreground px-2 py-1">Cohort</div>
        <div className="text-xs text-muted-foreground px-2 py-1 text-right">Total</div>
        {model.stages.map((stage) => (
          <div key={stage} className="text-xs text-muted-foreground text-center px-1 py-1">
            {stage}
          </div>
        ))}
        {model.rows.map((row) => (
          <div key={row.key} className="contents">
            <Tooltip>
              <TooltipTrigger render={<div className="text-xs text-foreground px-2 py-1 truncate" />}>
                {row.key}
              </TooltipTrigger>
              <TooltipContent>{row.key}</TooltipContent>
            </Tooltip>
            <div className="text-xs text-muted-foreground px-2 py-1 text-right tabular-nums">
              {formatCompactNumber(row.total)}
            </div>
            {row.values.map((value, i) => {
              const stage = model.stages[i]
              const pct = row.total > 0 && value != null ? (value / row.total) * 100 : null
              const description = describeCohortCell(row.key, stage, value, pct)
              return (
                <Tooltip key={stage}>
                  <TooltipTrigger
                    render={
                      <div
                        role="img"
                        aria-label={description}
                        className="aspect-square min-h-8 rounded-sm flex items-center justify-center text-[10px] font-medium tabular-nums"
                        style={{ backgroundColor: pct != null ? colorForPct(pct) : 'var(--muted)' }}
                      />
                    }
                  >
                    {pct != null ? `${Math.round(pct)}%` : ''}
                  </TooltipTrigger>
                  <TooltipContent>{description}</TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
