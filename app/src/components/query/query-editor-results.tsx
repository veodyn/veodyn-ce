'use client'

import { VisualizationTabs } from './visualization-tabs'
import { QueryExecutionStatus } from './query-execution-status'
import { getVisualization } from '@veodyn/viz'
import { readQueryError } from '@/lib/query-error'
import type { AdhocViz } from '@/lib/viz-choices'
import type { MockQueryResult, MockVisualization, QueryResultData } from '@/lib/mock-data'

const ADHOC_TABLE: MockVisualization[] = [
  { id: 0, type: 'TABLE', name: 'Table', description: '', options: {}, created_at: '', updated_at: '' },
]

const ADHOC_CHART_ID = -1

function adhocVisualizations(viz: AdhocViz): MockVisualization[] {
  if (viz.type === 'TABLE') return ADHOC_TABLE
  const type = getVisualization(viz.type)
  return [
    {
      id: ADHOC_CHART_ID,
      type: viz.type,
      name: viz.name || type?.displayName || viz.type,
      description: '',
      options: { ...(type?.defaultOptions ?? {}), ...viz.options },
      created_at: '',
      updated_at: '',
    },
    ...ADHOC_TABLE,
  ]
}

interface QueryEditorResultsProps {
  isExecuting: boolean
  error: unknown
  result: MockQueryResult | { data: QueryResultData } | null
  visualizations: MockVisualization[] | undefined
  adhocViz?: AdhocViz | null
  queryId?: number
  canEdit?: boolean
  isQuerySafe?: boolean
  isDirty?: boolean
}

export function QueryEditorResults({
  isExecuting,
  error,
  result,
  visualizations,
  adhocViz = null,
  queryId,
  canEdit = true,
  isQuerySafe = false,
  isDirty = false,
}: QueryEditorResultsProps) {
  const tabs =
    adhocViz != null ? adhocVisualizations(adhocViz) : (visualizations ?? ADHOC_TABLE)
  const failure = error != null ? readQueryError(error) : null
  return (
    <div className="flex-1 overflow-auto">
      {isExecuting && <QueryExecutionStatus />}
      {failure != null && (
        <div role="alert" className="space-y-2 p-4 text-sm">
          <p className="whitespace-pre-wrap text-destructive">{failure.message}</p>
          {failure.detail != null && (
            <details className="text-muted-foreground">
              <summary className="cursor-pointer text-xs">What the data source said</summary>
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-xs">
                {failure.detail}
              </pre>
            </details>
          )}
          {result != null && (
            <p className="text-xs text-muted-foreground">
              The results below are from an earlier run.
            </p>
          )}
        </div>
      )}
      {result && !isExecuting && (
        <VisualizationTabs
          visualizations={tabs}
          queryResult={result}
          queryId={queryId}
          canEdit={canEdit}
          isQuerySafe={isQuerySafe}
          isDirty={isDirty}
        />
      )}
    </div>
  )
}
