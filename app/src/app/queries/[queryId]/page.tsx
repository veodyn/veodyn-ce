'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { AskAboutThis } from '@/components/chat/ask-about-this'
import { Pencil, Play, RefreshCw } from 'lucide-react'
import { useQueryById } from '@/hooks/use-queries'
import { useTagVocabulary } from '@/hooks/use-tag-vocabulary'
import { useOptimisticTags } from '@/hooks/use-optimistic-tags'
import { useQueryResult, useExecuteQuery } from '@/hooks/use-query-execution'
import { EditInPlace } from '@/components/shared/edit-in-place'
import { Button } from '@/components/ui/button'
import { TagsControl } from '@/components/shared/tags-control'
import { FavoritesControl } from '@/components/shared/favorites-control'
import { useToast } from '@/components/shared/toast-provider'
import { TimeAgo } from '@/components/shared/time-ago'
import { VisualizationTabs } from '@/components/query/visualization-tabs'
import { ParametersBar } from '@/components/parameters/parameters-bar'
import { QuerySourceMenu } from '@/components/query/query-source-menu'
import { ScheduleDialog } from '@/components/query/schedule-dialog'
import { ApiKeyDialog } from '@/components/query/api-key-dialog'
import { AddToDashboardDialog } from '@/components/query/add-to-dashboard-dialog'
import { PermissionsEditorDialog } from '@/components/query/permissions-editor-dialog'
import { QueryDraftBadge } from '@/components/query/query-draft-badge'
import { useConfig } from '@/components/config/config-provider'
import { useUpdateQuery } from '@/hooks/use-queries'
import { useAuthStore } from '@/stores/auth-store'
import { formatQuerySchedule } from '@/lib/format-schedule'
import { PageContainer } from '@/components/layout/page-container'
import { PageLoading } from '@/components/layout/page-loading'
import { NoData } from '@/components/ui/no-data'
import { ScheduleIndicator } from '@/components/query/schedule-indicator'
import { resolveParameterValues } from '@/lib/parameters/dynamic-dates'

export default function QueryViewPage({ params }: { params: Promise<{ queryId: string }> }) {
  const { queryId } = use(params)
  const id = parseInt(queryId, 10)
  const { data: query, isLoading } = useQueryById(id)
  const { data: queryResult } = useQueryResult(query?.latest_query_data_id)
  const executeQuery = useExecuteQuery()
  const toast = useToast()
  const updateQuery = useUpdateQuery()
  const currentUser = useAuthStore((s) => s.currentUser)
  const tagSuggestions = useTagVocabulary().data
  const saveTags = useOptimisticTags(['query', id], (tags, options) =>
    updateQuery.mutate({ id, tags }, options)
  )
  const draftsEnabled = useConfig().features.query_drafts

  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [apiKeyOpen, setApiKeyOpen] = useState(false)
  const [addToDashOpen, setAddToDashOpen] = useState(false)
  const [permissionsOpen, setPermissionsOpen] = useState(false)
  const [appliedParams, setAppliedParams] = useState<Record<string, unknown> | null>(null)
  const [pendingParamCount, setPendingParamCount] = useState(0)

  if (isLoading) {
    return <PageLoading label="Loading query" />
  }

  if (!query) {
    return (
      <PageContainer>
        <NoData message="Query not found" />
      </PageContainer>
    )
  }

  const canEdit = Boolean(query.can_edit || currentUser?.isAdmin)
  const scheduleSummary = formatQuerySchedule(query.schedule)

  const effectiveParams =
    appliedParams ?? Object.fromEntries(query.options.parameters.map((p) => [p.name, p.value]))

  const executeWith = (parameters: Record<string, unknown>) => {
    executeQuery.mutate(
      {
        queryId: id,
        queryText: query.query,
        dataSourceId: query.data_source_id,
        savedQuery: true,
        parameters: resolveParameterValues(query.options.parameters, parameters, new Date()),
      },
      {
        onSuccess: () => toast.success('Query refreshed.'),
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : 'Query refresh failed.'),
      }
    )
  }

  const runQuery = () => executeWith(effectiveParams)

  const resultAt =
    executeQuery.data?.retrieved_at ?? queryResult?.retrieved_at ?? query.retrieved_at ?? null

  return (
    <PageContainer>
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="m-0">
              <EditInPlace
                value={query.name}
                onSave={(name) => updateQuery.mutate({ id, name })}
                className="font-display text-2xl font-medium"
              />
            </h1>
            {draftsEnabled && query.is_draft && <QueryDraftBadge />}
            <FavoritesControl type="queries" id={id} isFavorite={query.is_favorite ?? false} />
          </div>
          <div className="flex items-center gap-3 mt-2">
            <TagsControl
              tags={query.tags}
              editable={canEdit}
              onChange={saveTags}
              suggestions={tagSuggestions}
            />
            {resultAt !== null && (
              <span className="text-sm text-muted-foreground">
                Last result <TimeAgo date={resultAt} />
              </span>
            )}
            <span className="text-sm text-muted-foreground">
              Query edited <TimeAgo date={query.updated_at} />
            </span>
            {query.runtime > 0 && (
              <span className="text-sm text-muted-foreground">
                Runtime: {query.runtime.toFixed(2)}s
              </span>
            )}
            <ScheduleIndicator
              summary={scheduleSummary}
              onOpen={canEdit ? () => setScheduleOpen(true) : null}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={runQuery}
            disabled={executeQuery.isPending || pendingParamCount > 0}
          >
            {executeQuery.isPending ? (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            {executeQuery.isPending ? 'Refreshing…' : 'Refresh'}
          </Button>
          <AskAboutThis subject={{ kind: 'query', queryId: id }} label={query.name} />
          <Button variant="outline" render={<Link href={`/queries/${id}/source`} />}>
            <Pencil className="h-4 w-4" />
            Edit Source
          </Button>
          <QuerySourceMenu
            query={query}
            onOpenSchedule={() => setScheduleOpen(true)}
            onOpenApiKey={() => setApiKeyOpen(true)}
            onOpenAddToDashboard={() => setAddToDashOpen(true)}
            onOpenPermissions={() => setPermissionsOpen(true)}
          />
        </div>
      </div>

      {query.options.parameters.length > 0 && (
        <ParametersBar
          parameters={query.options.parameters}
          onChange={(values) => {
            setAppliedParams(values)
            executeWith(values)
          }}
          onDirtyChange={setPendingParamCount}
        />
      )}

      <VisualizationTabs
        visualizations={query.visualizations}
        queryResult={executeQuery.data ?? queryResult ?? null}
        queryId={id}
        canEdit={canEdit}
        isQuerySafe={query.is_safe}
        onRun={runQuery}
        isRunning={executeQuery.isPending}
        runDisabled={pendingParamCount > 0}
        fill
      />

      <ScheduleDialog
        key={JSON.stringify(query.schedule)}
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        schedule={query.schedule as { interval: number | null; time: string | null; day_of_week: string | null; until: string | null } | null}
        onSave={(schedule) => updateQuery.mutate({ id, schedule })}
      />
      <ApiKeyDialog
        open={apiKeyOpen}
        onClose={() => setApiKeyOpen(false)}
        queryId={id}
        apiKey={query.api_key}
      />
      <AddToDashboardDialog
        open={addToDashOpen}
        onClose={() => setAddToDashOpen(false)}
        queryId={id}
        visualizations={query.visualizations}
      />
      <PermissionsEditorDialog
        open={permissionsOpen}
        onClose={() => setPermissionsOpen(false)}
        objectId={id}
        authorId={query.user.id}
      />
    </PageContainer>
  )
}
