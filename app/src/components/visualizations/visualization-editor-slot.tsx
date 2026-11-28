'use client'

import { Suspense } from 'react'
import { getVisualization } from '@veodyn/viz'
import { CORE_EDITORS } from '@/lib/visualization-editors'
import type { QueryResultData } from '@/lib/mock-data'

interface VisualizationEditorSlotProps {
  type: string
  options: Record<string, unknown>
  data: QueryResultData
  onChange: (options: Record<string, unknown>) => void
}

export function VisualizationEditorSlot({
  type,
  options,
  data,
  onChange,
}: VisualizationEditorSlotProps) {
  const Editor = CORE_EDITORS[type] ?? getVisualization(type)?.Editor

  if (!Editor) {
    return <div className="text-sm text-muted-foreground">No editor for this type.</div>
  }

  return (
    <Suspense
      key={type}
      fallback={
        <div
          aria-hidden="true"
          className="h-40 w-full rounded-md bg-muted motion-safe:animate-pulse"
        />
      }
    >
      <Editor options={options} columns={data.columns} data={data} onChange={onChange} />
    </Suspense>
  )
}
