'use client'

import { useCallback, useRef, useState } from 'react'
import type { AdhocViz } from '@/lib/viz-choices'
import type { AuthoringMode } from './query-ai-authoring'
import { type VisualDraft, emptyVisualDraft } from './visual-builder-model'

interface UseVisualModeArgs {
  aiEnabled: boolean
  queryText: string
  applyAuthoredSql: (sql: string) => void
  runSql: (sql: string, viz: AdhocViz) => void
  saveSql: (sql: string) => void
}

export function useVisualMode({
  aiEnabled,
  queryText,
  applyAuthoredSql,
  runSql,
  saveSql,
}: UseVisualModeArgs) {
  const [mode, setMode] = useState<AuthoringMode>('pro')
  const [datasetId, setDatasetId] = useState<string | null>(null)
  const [compiledSql, setCompiledSql] = useState<string | null>(null)
  const [draft, setDraft] = useState<VisualDraft>(emptyVisualDraft)

  const publishedSql = useRef('')
  const publish = useCallback(
    (sql: string) => {
      publishedSql.current = sql
      applyAuthoredSql(sql)
    },
    [applyAuthoredSql]
  )

  const run = useCallback(
    (sql: string, viz: AdhocViz) => {
      publish(sql)
      runSql(sql, viz)
    },
    [publish, runSql]
  )

  const save = useCallback(
    (sql: string) => {
      publish(sql)
      saveSql(sql)
    },
    [publish, saveSql]
  )

  const switchToPro = useCallback(
    (sql: string) => {
      publish(sql)
      setMode('pro')
    },
    [publish]
  )

  const openProTab = useCallback(() => {
    const buffer = queryText.trim()
    const ours = buffer === '' || buffer === publishedSql.current.trim()
    if (compiledSql != null && ours) publish(compiledSql)
    setMode('pro')
  }, [queryText, compiledSql, publish])

  const changeDataset = useCallback((next: string) => {
    setCompiledSql(null)
    setDraft(emptyVisualDraft())
    setDatasetId(next)
  }, [])

  return {
    mode,
    setMode,
    active: aiEnabled && mode === 'visual',
    datasetId,
    changeDataset,
    draft,
    setDraft,
    setCompiledSql,
    run,
    save,
    switchToPro,
    openProTab,
  }
}
