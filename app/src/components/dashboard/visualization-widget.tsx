'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { RefreshCw, GripVertical } from 'lucide-react'
import type { MockDashboardWidget } from '@/lib/mock-data'
import { useQueryById } from '@/hooks/use-queries'
import { useUpdateVisualization } from '@/hooks/use-visualizations'
import { useWidgetData } from '@/hooks/use-widget-data'
import { widgetParameters } from '@/lib/parameters/dashboard-parameters'
import { usePolicy } from '@/lib/policy'
import { visualizationData } from '@veodyn/viz'
import { useToast } from '@/components/shared/toast-provider'
import { EditVisualizationDialog } from '@/components/visualizations/edit-visualization-dialog'
import { VisualizationRenderer } from '@veodyn/viz/components/visualizations/visualization-renderer'
import { VisualizationErrorBoundary } from '@veodyn/viz/components/visualizations/visualization-error-boundary'
import { annotationsForWidget } from '@veodyn/viz/lib/annotation-overlay'
import type { Annotation } from '@veodyn/viz/types/annotation'
import { ExpandedWidgetDialog } from './expanded-widget-dialog'
import { AnnotationDialog } from './annotation-dialog'
import { WidgetControls } from './widget-controls'
import { widgetXValues } from './widget-x-values'

interface VisualizationWidgetProps {
  widget: MockDashboardWidget
  isEditing: boolean
  onRemove?: () => void
  annotations?: Annotation[]
  dashboardValues?: Record<string, unknown>
  isPublic?: boolean
}

export function VisualizationWidget({
  widget,
  isEditing,
  onRemove,
  annotations,
  dashboardValues,
  isPublic = false,
}: VisualizationWidgetProps) {
  const viz = widget.visualization as NonNullable<typeof widget.visualization>
  const queryId = viz.query.id
  const { data: query } = useQueryById(viz.query.name ? undefined : queryId)
  const queryName = viz.query.name ?? query?.name
  const parameters = useMemo(
    () => widgetParameters(widget, dashboardValues ?? {}),
    [widget, dashboardValues]
  )
  const { data: queryResult, isLoading, isRefetching, refresh } = useWidgetData(widget, parameters)
  const [expanded, setExpanded] = useState(false)
  const [annotateOpen, setAnnotateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const toast = useToast()
  const updateViz = useUpdateVisualization()
  const canEditViz = usePolicy().canEditQuery(viz.query)

  useEffect(() => {
    setNow(Date.now())
    const interval = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(interval)
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }

  const handleSaveViz = (next: { type: string; name: string; options: Record<string, unknown> }) => {
    updateViz.mutate(
      { queryId, vizId: viz.id, type: next.type, name: next.name, options: next.options },
      {
        onError: () => toast.error(`Could not save ${next.name}. Your changes are not stored.`),
      }
    )
    setEditOpen(false)
  }

  const visualization = {
    id: viz.id,
    type: viz.type,
    name: viz.name,
    description: viz.description,
    options: viz.options,
    created_at: '',
    updated_at: '',
  }

  const chartXInfo =
    viz.type === 'CHART' && queryResult?.data ? widgetXValues(visualization, queryResult.data) : null
  const placedAnnotations = chartXInfo?.xIsDatetime
    ? annotationsForWidget(annotations ?? [], widget.id, chartXInfo.xValues)
    : undefined

  const data = visualizationData(viz.type, queryResult?.data)

  const title = queryName ?? `Query #${queryId}`

  return (
    <>
      <div className="h-full bg-card rounded-lg border flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {isEditing && (
              <div className="widget-drag-handle shrink-0 cursor-move">
                <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            )}
            {isPublic ? (
              <span title={title} className="min-w-0 truncate text-sm font-medium">
                {title}
              </span>
            ) : (
              <Link
                href={`/queries/${queryId}`}
                title={title}
                className="min-w-0 truncate text-sm font-medium hover:text-primary"
              >
                {title}
              </Link>
            )}
            {viz.name !== 'Table' && (
              <span className="shrink truncate text-xs text-muted-foreground">· {viz.name}</span>
            )}
          </div>
          <WidgetControls
            now={now}
            retrievedAt={queryResult?.retrieved_at}
            onRefresh={handleRefresh}
            refreshing={refreshing || isRefetching}
            onExpand={() => setExpanded(true)}
            onAnnotate={() => setAnnotateOpen(true)}
            canEdit={canEditViz && data != null}
            onEdit={() => setEditOpen(true)}
            queryId={queryId}
            isPublic={isPublic}
            isEditing={isEditing}
            onRemove={onRemove}
            ask={{
              subject: { kind: 'widget', dashboardId: widget.dashboard_id, widgetId: widget.id },
              label: title,
            }}
          />
        </div>
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : data ? (
            <VisualizationErrorBoundary>
              <VisualizationRenderer
                visualization={visualization}
                data={data}
                annotations={placedAnnotations}
              />
            </VisualizationErrorBoundary>
          ) : (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              No data
            </div>
          )}
        </div>
      </div>
      {data && (
        <ExpandedWidgetDialog
          open={expanded}
          onClose={() => setExpanded(false)}
          title={`${queryName ?? 'Query'} · ${viz.name}`}
          visualization={visualization}
          data={data}
          annotations={placedAnnotations}
        />
      )}
      {data && editOpen && (
        <EditVisualizationDialog
          key={viz.id}
          open
          onClose={() => setEditOpen(false)}
          visualization={visualization}
          data={data}
          note={`Saved on ${queryName ?? `query #${queryId}`}. Every dashboard and report showing this visualization draws the change.`}
          onSave={handleSaveViz}
        />
      )}
      {!isPublic && (
        <AnnotationDialog
          open={annotateOpen}
          onClose={() => setAnnotateOpen(false)}
          dashboardId={widget.dashboard_id}
          widgetId={widget.id}
        />
      )}
    </>
  )
}
