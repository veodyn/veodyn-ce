'use client'

import { Plug } from 'lucide-react'
import { visualizationLabel, visualizationOrigin } from '@veodyn/viz'

export function VisualizationTypeLabel({ type }: { type: string }) {
  const isPlugin = visualizationOrigin(type) === 'plugin'
  return (
    <span className="flex items-center gap-1.5">
      {isPlugin && (
        <Plug className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      {visualizationLabel(type)}
    </span>
  )
}
