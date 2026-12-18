'use client'

import { use, useState, useCallback, useMemo } from 'react'
import { Save, X, Plus, Type } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useDashboard, useUpdateDashboard } from '@/hooks/use-dashboards'
import { useCreateWidget, useUpdateWidget, useDeleteWidget, useSaveLayout } from '@/hooks/use-widgets'
import { useAnnotations } from '@/hooks/use-annotations'
import { useTagVocabulary } from '@/hooks/use-tag-vocabulary'
import { useOptimisticTags } from '@/hooks/use-optimistic-tags'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/shared/icon-button'
import { EditInPlace } from '@/components/shared/edit-in-place'
import { TagsControl } from '@/components/shared/tags-control'
import { FavoritesControl } from '@/components/shared/favorites-control'
import { DashboardGrid } from '@/components/dashboard/dashboard-grid'
import type { WidgetPosition } from '@/components/dashboard/layout-changes'
import { ParametersBar } from '@/components/parameters/parameters-bar'
import { collectDashboardParameters } from '@/lib/parameters/dashboard-parameters'
import { parameterValuesFromSearch, withValues } from '@/lib/parameters/url-parameters'
import { AddWidgetDialog, type ParameterMapping } from '@/components/dashboard/add-widget-dialog'
import { TextboxDialog } from '@/components/dashboard/textbox-dialog'
import { EditWithAiButton } from '@/components/chat/edit-with-ai-button'
import { RefreshRatePicker } from '@/components/dashboard/refresh-rate-picker'
import { ShareDashboardDialog } from '@/components/dashboard/share-dashboard-dialog'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/shared/toast-provider'
import { PageContainer } from '@/components/layout/page-container'
import { PageLoading } from '@/components/layout/page-loading'
import { NoData } from '@/components/ui/no-data'
import { DashboardViewActions } from './dashboard-view-actions'

export default function DashboardViewPage({ params }: { params: Promise<{ dashboardId: string }> }) {
  const { dashboardId } = use(params)
  const id = parseInt(dashboardId, 10)
  const { data: dashboard, isLoading } = useDashboard(id)
  const { data: annotations } = useAnnotations(id)
  const updateDashboard = useUpdateDashboard()
  const createWidget = useCreateWidget()
  const updateWidget = useUpdateWidget()
  const deleteWidget = useDeleteWidget()
  const saveLayout = useSaveLayout()
  const [isEditing, setIsEditing] = useState(false)
  const [addWidgetOpen, setAddWidgetOpen] = useState(false)
  const [textboxOpen, setTextboxOpen] = useState(false)
  const [editingTextbox, setEditingTextbox] = useState<{ id: number; text: string } | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const search = useSearchParams()
  const searchKey = search.toString()
  const [applied, setApplied] = useState<{ searchKey: string; values: Record<string, unknown> } | null>(null)
  const qc = useQueryClient()
  const toast = useToast()
  const tagSuggestions = useTagVocabulary().data
  const saveTags = useOptimisticTags(['dashboard', id], (tags, options) =>
    updateDashboard.mutate({ id, tags }, options)
  )

  const handleRefresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['query-result'] })
    qc.invalidateQueries({ queryKey: ['widget-data'] })
  }, [qc])

  const dashboardParameters = useMemo(
    () => collectDashboardParameters(dashboard?.widgets ?? []),
    [dashboard]
  )

  const linkedValues = useMemo(
    () => parameterValuesFromSearch(new URLSearchParams(searchKey), dashboardParameters),
    [searchKey, dashboardParameters]
  )
  const barParameters = useMemo(() => withValues(dashboardParameters, linkedValues), [dashboardParameters, linkedValues])
  const dashboardValues = applied?.searchKey === searchKey ? applied.values : linkedValues

  const existingDashboardParams = useMemo(() => {
    if (!dashboard) return []
    const params = new Set<string>()
    for (const w of dashboard.widgets) {
      const mappings = w.options.parameterMappings
      if (mappings && typeof mappings === 'object') {
        for (const [key, mapping] of Object.entries(mappings)) {
          const m = mapping as { type?: string; mapTo?: string }
          if (m.type === 'dashboard-add-new' || m.type === 'dashboard-map-to-existing') {
            params.add(m.mapTo ?? key)
          }
        }
      }
    }
    return [...params]
  }, [dashboard])

  if (isLoading) {
    return <PageLoading rows={4} label="Loading dashboard" />
  }

  if (!dashboard) {
    return (
      <PageContainer>
        <NoData message="Dashboard not found" />
      </PageContainer>
    )
  }

  const canEdit = Boolean(dashboard.can_edit)

  const handlePositionsChange = (changed: WidgetPosition[]) => {
    const moved = new Map(changed.map((p) => [p.id, p]))
    const movedWidgets = dashboard.widgets.flatMap((w) => {
      const pos = moved.get(w.id)
      if (!pos) return []
      return [{ ...w, options: { ...w.options, position: { col: pos.col, row: pos.row, sizeX: pos.sizeX, sizeY: pos.sizeY } } }]
    })
    saveLayout.mutate(
      { dashboardId: id, widgets: movedWidgets },
      { onError: () => toast.error('Layout not saved. Reload the page to see the saved arrangement.') }
    )
  }

  const handleAddWidget = (
    queryId: number,
    viz: { id: number; type: string; name: string; description: string; options: Record<string, unknown> },
    position: { col: number; row: number; sizeX: number; sizeY: number },
    paramMappings: ParameterMapping[]
  ) => {
    const parameterMappings: Record<string, unknown> = {}
    for (const m of paramMappings) {
      parameterMappings[m.name] = {
        type: m.type,
        mapTo: m.mapTo,
        value: m.value,
        title: m.title,
      }
    }

    createWidget.mutate({
      dashboardId: id,
      visualization: { ...viz, query: { id: queryId } },
      width: 1,
      options: {
        position,
        ...(paramMappings.length > 0 ? { parameterMappings } : {}),
      },
    })
  }

  const handleAddTextbox = (text: string) => {
    if (editingTextbox) {
      const widget = dashboard.widgets.find((w) => w.id === editingTextbox.id)
      updateWidget.mutate({
        dashboardId: id,
        widgetId: editingTextbox.id,
        text,
        options: widget?.options ?? { position: { col: 0, row: 0, sizeX: 6, sizeY: 4 } },
      })
      setEditingTextbox(null)
    } else {
      const maxRow = dashboard.widgets.reduce((max, w) => Math.max(max, w.options.position.row + w.options.position.sizeY), 0)
      createWidget.mutate({
        dashboardId: id,
        text,
        width: 1,
        options: { position: { col: 0, row: maxRow, sizeX: 6, sizeY: 4 } },
      })
    }
  }

  const handleRemoveWidget = (widgetId: number) => {
    deleteWidget.mutate(
      { dashboardId: id, widgetId },
      { onError: () => toast.error('Could not remove that widget. It is still on the dashboard.') }
    )
  }

  const handleEditWidget = (widget: typeof dashboard.widgets[0]) => {
    if (widget.text != null) {
      setEditingTextbox({ id: widget.id, text: widget.text })
      setTextboxOpen(true)
    }
  }

  return (
    <PageContainer>
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="m-0">
              <EditInPlace
                value={dashboard.name}
                onSave={(name) => updateDashboard.mutate({ id, name })}
                isEditable={canEdit}
                className="font-display text-2xl font-medium"
              />
            </h1>
            <FavoritesControl
              type="dashboards"
              id={id}
              isFavorite={dashboard.is_favorite ?? false}
            />
          </div>
          <div className="flex items-center gap-3 mt-2">
            <TagsControl tags={dashboard.tags} editable={canEdit} onChange={saveTags} suggestions={tagSuggestions} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <RefreshRatePicker onRefresh={handleRefresh} />
          {isEditing ? (
            <>
              <Button variant="outline" onClick={() => setAddWidgetOpen(true)}>
                <Plus className="h-4 w-4" />
                Widget
              </Button>
              <Button variant="outline" onClick={() => { setEditingTextbox(null); setTextboxOpen(true) }}>
                <Type className="h-4 w-4" />
                Textbox
              </Button>
              <EditWithAiButton dashboardId={id} />
              <Button onClick={() => setIsEditing(false)}>
                <Save className="h-4 w-4" />
                Done Editing
              </Button>
              <IconButton
                tooltip="Exit editing"
                variant="outline"
                size="icon"
                onClick={() => setIsEditing(false)}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </>
          ) : (
            <DashboardViewActions
              dashboard={dashboard}
              onEdit={() => setIsEditing(true)}
              onShare={() => setShareOpen(true)}
            />
          )}
        </div>
      </div>

      {!isEditing && dashboardParameters.length > 0 && (
        <ParametersBar
          key={searchKey}
          parameters={barParameters}
          onChange={(values) => setApplied({ searchKey, values })}
        />
      )}

      <DashboardGrid
        widgets={dashboard.widgets}
        isEditing={isEditing}
        onPositionsChange={handlePositionsChange}
        onEditWidget={handleEditWidget}
        onRemoveWidget={handleRemoveWidget}
        annotations={annotations}
        dashboardValues={dashboardValues}
      />

      <AddWidgetDialog
        open={addWidgetOpen}
        onClose={() => setAddWidgetOpen(false)}
        existingWidgets={dashboard.widgets}
        existingDashboardParams={existingDashboardParams}
        onAdd={handleAddWidget}
      />

      <TextboxDialog
        open={textboxOpen}
        onClose={() => { setTextboxOpen(false); setEditingTextbox(null) }}
        initialText={editingTextbox?.text ?? ''}
        onSave={handleAddTextbox}
      />

      <ShareDashboardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        dashboard={dashboard}
      />
    </PageContainer>
  )
}
