'use client'

import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { USE_REAL_API } from '@/services/redash/config'
import * as execution from '@/services/redash/execution'
import type { MockDashboardWidget } from '@/lib/mock-data'
import { required } from '@/lib/required'
import { widgetParameters } from '@/lib/parameters/dashboard-parameters'

export function useWidgetData(
  widget: MockDashboardWidget,
  given?: Record<string, unknown>
) {
  const parameters = useMemo(() => given ?? widgetParameters(widget, {}), [given, widget])
  const store = useMockDataStore()
  const queryClient = useQueryClient()
  const viz = widget.visualization
  const queryId = viz?.query.id
  const queryKey = ['widget-data', widget.id, queryId, parameters]
  const isParameterised = (viz?.query.options?.parameters?.length ?? 0) > 0

  const query = useQuery({
    queryKey,
    enabled: !!viz,
    queryFn: async () => {
      if (!USE_REAL_API) {
        const q = store.queries.find((q) => q.id === queryId)
        if (!q?.latest_query_data_id) return null
        return store.queryResults[q.latest_query_data_id] ?? null
      }

      const source = required(viz, 'the widget visualization')

      if (!isParameterised) {
        const inline = source.query.latest_query_data
        if (inline?.data?.rows?.length) {
          return inline
        }

        if (source.query.latest_query_data_id != null) {
          try {
            return await execution.getResult(source.query.latest_query_data_id)
          } catch {
          }
        }
      }

      try {
        return await execution.executeSavedQuery(source.query.id, { parameters })
      } catch {
        return null
      }
    },
  })

  const refetch = query.refetch
  const refresh = useCallback(async () => {
    if (!viz || !USE_REAL_API) {
      await refetch()
      return
    }
    const result = await execution.executeSavedQuery(viz.query.id, { maxAge: 0, parameters })
    queryClient.setQueryData(['widget-data', widget.id, queryId, parameters], result)
  }, [viz, queryClient, widget.id, queryId, refetch, parameters])

  return { ...query, refresh }
}
