'use client'

import { Play, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { VisualizationErrorBoundary } from '@veodyn/viz/components/visualizations/visualization-error-boundary'
import { VisualizationRenderer } from '@veodyn/viz/components/visualizations/visualization-renderer'
import type { MockVisualization, QueryResultData } from '@/lib/mock-data'
import { visualizationData } from '@veodyn/viz'
import type { RedashTableColumnOptions, RedashTableOptions } from '@/services/redash/types'
import { useAppResultDownloads } from '@/components/viz-app-context'
import { QueryResultTable } from '@veodyn/viz/components/query/query-result-table'

export interface VisualizationTabPanelProps {
  viz: MockVisualization
  resultData: QueryResultData | null
  isRunning: boolean
  onRun?: () => void
  runDisabled?: boolean
  queryId?: number
  onColumnsChange?: (columns: RedashTableColumnOptions[]) => void
}

export function VisualizationTabPanel({
  viz,
  resultData,
  isRunning,
  onRun,
  runDisabled = false,
  queryId,
  onColumnsChange,
}: VisualizationTabPanelProps) {
  const downloads = useAppResultDownloads(queryId)
  const data = visualizationData(viz.type, resultData)

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-12 text-sm text-muted-foreground">
        <p className="m-0">{isRunning ? 'Running the query…' : 'Run the query to see results'}</p>
        {onRun && (
          <Button onClick={onRun} disabled={isRunning || runDisabled}>
            {isRunning ? (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            Run query
          </Button>
        )}
      </div>
    )
  }

  if (viz.type === 'TABLE') {
    const { columns } = (viz.options ?? {}) as RedashTableOptions
    return (
      <QueryResultTable
        data={data}
        columns={columns}
        downloads={downloads}
        onColumnsChange={onColumnsChange}
      />
    )
  }

  return (
    <VisualizationErrorBoundary>
      <VisualizationRenderer visualization={viz} data={data} />
    </VisualizationErrorBoundary>
  )
}
