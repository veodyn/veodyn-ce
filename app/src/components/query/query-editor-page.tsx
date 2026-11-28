'use client'

import { useState, useCallback, type ComponentProps } from 'react'
import { useQueryById, useUpdateQuery } from '@/hooks/use-queries'
import { useExecuteQuery, useQueryResult, useFormatQuery } from '@/hooks/use-query-execution'
import { useDataSources, useDataSourceSchema } from '@/hooks/use-data-sources'
import { useAiEnabled } from '@/hooks/use-ai'
import { UnsavedChangesGuard } from '@/components/shared/unsaved-changes-guard'
import type { AdhocViz } from '@/lib/viz-choices'
import { QueryEditorHeader } from './query-editor-header'
import { QueryEditorSidebar } from './query-editor-sidebar'
import { EditorControls } from './editor-controls'
import { QueryEditorResults } from './query-editor-results'
import { QueryEditorSplitPane } from './query-editor-split-pane'
import { QueryAuthoringModeTabs, QueryAiPromptBar } from './query-ai-authoring'
import { QueryVisualPane } from './query-visual-pane'
import { QueryEditorDialogs, type QueryEditorDialog } from './query-editor-dialogs'
import { useQueryBuffer } from './use-query-buffer'
import { useVisualMode } from './use-visual-mode'
import { useEditorParameters } from './use-editor-parameters'
import { useSaveSql } from './use-save-sql'
import { useAuthStore } from '@/stores/auth-store'
import { QueryEditorParameterStrip } from './query-editor-parameter-strip'

const EDITOR_CONTAINER_ID = 'query-editor-container'

interface QueryEditorPageProps {
  queryId?: number
}

export function QueryEditorPage({ queryId }: QueryEditorPageProps) {
  const { data: existingQuery } = useQueryById(queryId)
  const { data: dataSources } = useDataSources()
  const currentUser = useAuthStore((s) => s.currentUser)
  const updateQuery = useUpdateQuery()
  const executeQuery = useExecuteQuery()
  const formatQuery = useFormatQuery()

  const { queryText, setQuery, appendQuery, dataSourceId, setDataSourceId, isDirty, setIsDirty } =
    useQueryBuffer(existingQuery, dataSources)

  const [autoLimit, setAutoLimit] = useState(true)

  const isSqlDataSource = dataSources?.find((source) => source.id === dataSourceId)?.syntax === 'sql'

  const params = useEditorParameters(queryText, existingQuery, setIsDirty)

  const [dialog, setDialog] = useState<QueryEditorDialog | null>(null)

  const aiEnabled = useAiEnabled()

  const { data: schema } = useDataSourceSchema(dataSourceId || undefined)
  const { data: existingResult } = useQueryResult(existingQuery?.latest_query_data_id)

  const [runViz, setRunViz] = useState<AdhocViz | null>(null)

  const runSql = useCallback(
    (sql: string, viz: AdhocViz | null = null) => {
      let finalQuery = sql
      if (autoLimit && isSqlDataSource && !sql.toLowerCase().includes('limit')) {
        finalQuery += '\nLIMIT 1000'
      }
      setRunViz(viz)
      executeQuery.mutate({
        queryId,
        queryText: finalQuery,
        dataSourceId,
        parameters: params.executionValues(),
      })
    },
    [queryId, dataSourceId, autoLimit, isSqlDataSource, executeQuery, params]
  )

  const handleExecute = useCallback(() => runSql(queryText), [runSql, queryText])

  const { saveSql, isSaving } = useSaveSql({
    queryId,
    existingQuery,
    dataSourceId,
    parameters: params.parameters,
    setIsDirty,
  })

  const visual = useVisualMode({
    aiEnabled,
    queryText,
    applyAuthoredSql: setQuery,
    runSql,
    saveSql,
  })

  const handleSave = useCallback(() => saveSql(queryText), [saveSql, queryText])

  const handleFormat = useCallback(async () => {
    const formatted = await formatQuery.mutateAsync(queryText)
    setQuery(formatted)
  }, [queryText, formatQuery, setQuery])

  const currentResult = executeQuery.data ?? existingResult ?? null

  const resultsProps: ComponentProps<typeof QueryEditorResults> = {
    isExecuting: executeQuery.isPending,
    error: executeQuery.error,
    result: currentResult,
    visualizations: existingQuery?.visualizations,
    adhocViz: executeQuery.data ? runViz : null,
    queryId,
    canEdit: !existingQuery || Boolean(existingQuery.can_edit || currentUser?.isAdmin),
    isQuerySafe: existingQuery?.is_safe ?? false,
    isDirty,
  }

  return (
    <div className="flex flex-col h-screen">
      <UnsavedChangesGuard
        isDirty={isDirty}
        title="Leave this query without saving?"
        description="The SQL in the editor has not been saved. Leaving now discards it."
        confirmLabel="Discard SQL"
      />
      <QueryEditorHeader
        existingQuery={existingQuery}
        isDirty={isDirty}
        queryId={queryId}
        onOpenSchedule={() => setDialog('schedule')}
        onOpenApiKey={() => setDialog('apiKey')}
        onOpenAddToDashboard={() => setDialog('addToDashboard')}
        onOpenPermissions={() => setDialog('permissions')}
      />

      {aiEnabled && (
        <QueryAuthoringModeTabs
          mode={visual.mode}
          onModeChange={visual.setMode}
          onRequestPro={visual.openProTab}
          isDirty={isDirty}
        />
      )}

      <div className="flex flex-1 min-h-0">
        {!visual.active && (
          <QueryEditorSidebar
            dataSources={dataSources ?? []}
            dataSourceId={dataSourceId}
            onDataSourceIdChange={setDataSourceId}
            schema={schema ?? []}
            onInsert={appendQuery}
          />
        )}

        <div id={EDITOR_CONTAINER_ID} className="flex-1 flex flex-col min-w-0">
          {aiEnabled && visual.mode === 'pro' && (
            <QueryAiPromptBar
              schema={schema ?? []}
              currentSql={queryText}
              onGenerated={setQuery}
              dataSource={dataSources?.find((source) => source.id === dataSourceId) ?? null}
            />
          )}
          {!visual.active && (
            <EditorControls
              onExecute={handleExecute}
              onSave={handleSave}
              onFormat={handleFormat}
              isExecuting={executeQuery.isPending}
              isSaving={isSaving}
              isDirty={isDirty}
              autoLimit={autoLimit}
              onAutoLimitChange={setAutoLimit}
              showAutoLimit={isSqlDataSource}
            />
          )}

          {!visual.active && <QueryEditorParameterStrip params={params} />}

          {visual.active ? (
            <>
              <QueryVisualPane
                datasetId={visual.datasetId}
                onDatasetIdChange={visual.changeDataset}
                dataSources={dataSources ?? []}
                dataSourceId={dataSourceId}
                onDataSourceIdChange={setDataSourceId}
                onCompile={visual.run}
                onSwitchToPro={visual.switchToPro}
                onSave={visual.save}
                isSaving={isSaving}
                draft={visual.draft}
                onDraftChange={visual.setDraft}
                onCompiledSqlChange={visual.setCompiledSql}
              />
              <QueryEditorResults {...resultsProps} />
            </>
          ) : (
            <QueryEditorSplitPane
              editor={{
                value: queryText,
                onChange: setQuery,
                onExecute: handleExecute,
                onSave: handleSave,
                schema: schema ?? [],
              }}
              results={resultsProps}
            />
          )}
        </div>
      </div>

      {existingQuery && (
        <QueryEditorDialogs
          query={existingQuery}
          open={dialog}
          onClose={() => setDialog(null)}
          onSaveSchedule={(schedule) => updateQuery.mutate({ id: existingQuery.id, schedule })}
        />
      )}
    </div>
  )
}
