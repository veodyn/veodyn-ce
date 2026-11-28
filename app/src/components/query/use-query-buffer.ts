'use client'

import { useCallback, useEffect, useState } from 'react'
import { appendSqlToken } from '@/lib/sql-insert'

interface SeedableQuery {
  id: number
  query: string
  data_source_id: number
}

interface SelectableSource {
  id: number
  syntax?: string | null
}

export function useQueryBuffer(
  existingQuery: SeedableQuery | null | undefined,
  dataSources: SelectableSource[] | undefined
) {
  const [queryText, setQueryText] = useState(existingQuery?.query ?? '')
  const [dataSourceId, setDataSourceId] = useState<number>(existingQuery?.data_source_id ?? 0)
  const [isDirty, setIsDirty] = useState(false)

  const [seededQueryId, setSeededQueryId] = useState<number | undefined>(undefined)
  if (existingQuery && seededQueryId !== existingQuery.id) {
    setSeededQueryId(existingQuery.id)
    if (!isDirty) {
      setQueryText(existingQuery.query)
      setDataSourceId(existingQuery.data_source_id)
    }
  }
  if (dataSourceId === 0 && dataSources && dataSources.length > 0) {
    setDataSourceId((dataSources.find((source) => source.syntax === 'sql') ?? dataSources[0]).id)
  }

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  const setQuery = useCallback(
    (value: string) => {
      if (value === queryText) return
      setQueryText(value)
      setIsDirty(true)
    },
    [queryText]
  )

  const appendQuery = useCallback((text: string) => {
    setQueryText((previous) => appendSqlToken(previous, text))
    setIsDirty(true)
  }, [])

  return {
    queryText,
    setQuery,
    appendQuery,
    dataSourceId,
    setDataSourceId,
    isDirty,
    setIsDirty,
  }
}
