'use client'

import { useState, type CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import type { MockVisualization, MockQueryResult, QueryResultData } from '@/lib/mock-data'
import { EditVisualizationDialog } from '@/components/visualizations/edit-visualization-dialog'
import { VisualizationTabPanel } from './visualization-tab-panel'
import { VisualizationTabActions } from './visualization-tab-actions'
import { EmbedDialog } from './embed-dialog'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { useToast } from '@/components/shared/toast-provider'
import { useCreateVisualization, useUpdateVisualization, useDeleteVisualization } from '@/hooks/use-visualizations'
import { IconButton } from '@/components/shared/icon-button'
import { isSavedVisualization } from '@/lib/viz-choices'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CHART_FILL_VAR } from '@veodyn/viz/components/visualizations/chart/chart-frame'
import { useColumnOrderSave } from '@/hooks/use-column-order-save'
import { FILL_HEIGHT } from './visualization-fill-height'

interface VisualizationTabsProps {
  visualizations: MockVisualization[]
  queryResult: MockQueryResult | { data: QueryResultData } | null
  queryId?: number
  canEdit?: boolean
  isQuerySafe?: boolean
  isDirty?: boolean
  onRun?: () => void
  isRunning?: boolean
  runDisabled?: boolean
  fill?: boolean
}

export function VisualizationTabs({
  visualizations,
  queryResult,
  queryId,
  canEdit = true,
  isQuerySafe = false,
  isDirty = false,
  onRun,
  isRunning = false,
  runDisabled = false,
  fill = false,
}: VisualizationTabsProps) {
  const [activeTab, setActiveTab] = useState(visualizations[0]?.id ?? 0)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingViz, setEditingViz] = useState<MockVisualization | undefined>(undefined)
  const [deletingViz, setDeletingViz] = useState<MockVisualization | null>(null)
  const [publishingViz, setPublishingViz] = useState<MockVisualization | null>(null)
  const toast = useToast()
  const createViz = useCreateVisualization()
  const updateViz = useUpdateVisualization()
  const deleteViz = useDeleteVisualization()
  const saveColumnOrder = useColumnOrderSave(queryId)

  const resultData = queryResult?.data ?? null

  const activeExists = visualizations.some((v) => v.id === activeTab)
  const effectiveActiveTab = activeExists ? activeTab : (visualizations[0]?.id ?? 0)

  const handleAddNew = () => {
    setEditingViz(undefined)
    setEditDialogOpen(true)
  }

  const handleEdit = (viz: MockVisualization) => {
    setEditingViz(viz)
    setEditDialogOpen(true)
  }

  const handleDelete = () => {
    if (!queryId || !deletingViz) return
    const vizId = deletingViz.id
    const name = deletingViz.name
    deleteViz.mutate(
      { queryId, vizId },
      {
        onSuccess: () => {
          setDeletingViz(null)
          if (activeTab === vizId) {
            const next = visualizations.find((v) => v.id !== vizId)
            setActiveTab(next?.id ?? 0)
          }
        },
        onError: () => {
          setDeletingViz(null)
          toast.error(`Could not delete ${name}. It is still here.`)
        },
      }
    )
  }

  const handleSave = (vizData: { type: string; name: string; options: Record<string, unknown> }) => {
    if (!queryId) return
    if (editingViz) {
      updateViz.mutate(
        {
          queryId,
          vizId: editingViz.id,
          type: vizData.type,
          name: vizData.name,
          options: vizData.options,
        },
        {
          onError: () => toast.error(`Could not save ${vizData.name}. Your changes are not stored.`),
        }
      )
    } else {
      createViz.mutate(
        {
          queryId,
          type: vizData.type,
          name: vizData.name,
          options: vizData.options,
        },
        {
          onSuccess: (created) => setActiveTab(created.id),
          onError: () =>
            toast.error(`Could not add ${vizData.name}. It was not saved to this query.`),
        }
      )
    }
  }

  return (
    <div className="flex flex-col">
      <Tabs value={String(effectiveActiveTab)} onValueChange={(v) => { if (v != null) setActiveTab(Number(v)) }} className="gap-0">
        <div className="flex items-center border-b bg-card px-2">
          <TabsList variant="line">
            {visualizations.map((viz) => (
              <div key={viz.id} className="relative flex items-center">
                <TabsTrigger
                  value={String(viz.id)}
                  onDoubleClick={
                    queryId && canEdit && isSavedVisualization(viz)
                      ? () => handleEdit(viz)
                      : undefined
                  }
                >
                  {viz.name}
                </TabsTrigger>
                {queryId && effectiveActiveTab === viz.id && isSavedVisualization(viz) && (
                  <VisualizationTabActions
                    viz={viz}
                    queryId={queryId}
                    canModify={canEdit}
                    canDelete={canEdit && viz.type !== 'TABLE'}
                    onEdit={() => handleEdit(viz)}
                    onPublish={() => setPublishingViz(viz)}
                    onDelete={() => setDeletingViz(viz)}
                    isDirty={isDirty}
                  />
                )}
              </div>
            ))}
          </TabsList>
          {queryId && canEdit && (
            <IconButton tooltip="Add visualization" variant="ghost" size="sm" onClick={handleAddNew}>
              <Plus className="h-4 w-4" />
            </IconButton>
          )}
        </div>
        {visualizations.map((viz) => (
          <TabsContent
            key={viz.id}
            value={String(viz.id)}
            className="flex-1"
            style={fill ? ({ [CHART_FILL_VAR]: FILL_HEIGHT } as CSSProperties) : undefined}
          >
            <VisualizationTabPanel
              viz={viz}
              resultData={resultData}
              isRunning={isRunning}
              onRun={onRun}
              runDisabled={runDisabled}
              queryId={queryId}
              onColumnsChange={
                queryId && canEdit && isSavedVisualization(viz) ? saveColumnOrder(viz) : undefined
              }
            />
          </TabsContent>
        ))}
      </Tabs>
      {resultData && editDialogOpen && (
        <EditVisualizationDialog
          key={editingViz?.id ?? 'new'}
          open
          onClose={() => setEditDialogOpen(false)}
          visualization={editingViz}
          data={resultData}
          onSave={handleSave}
        />
      )}

      {publishingViz && queryId && (
        <EmbedDialog
          key={publishingViz.id}
          open
          onClose={() => setPublishingViz(null)}
          visualizationId={publishingViz.id}
          queryId={queryId}
          isSafe={isQuerySafe}
          shareToken={publishingViz.api_key ?? null}
        />
      )}

      <ConfirmDialog
        open={deletingViz !== null}
        onOpenChange={(next) => {
          if (!next) setDeletingViz(null)
        }}
        title="Delete visualization?"
        description={
          <>
            <strong>{deletingViz?.name}</strong> will be removed from this query. Any dashboard
            widget built on it will lose what it was showing. This cannot be undone.
          </>
        }
        isPending={deleteViz.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
