'use client'

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { USE_REAL_API } from '@/services/redash/config'
import * as vizService from '@/services/redash/visualizations'
import { AppError, ErrorIds } from '@/lib/errorIds'
import { canonicalParameters, type PublicParameters } from '@veodyn/viz/embed/public-request'
import { usePublicPollInterval } from '@veodyn/viz/embed/use-public-poll'
import type { MockQuery, MockVisualization } from '@/lib/mock-data'

function requireBackend(action: string): never {
  throw new AppError(
    ErrorIds.CFG_ENV_MISSING,
    `${action} needs a connected Redash backend.`,
    { action }
  )
}

function invalidateOwningQuery(qc: QueryClient, queryId: number) {
  qc.invalidateQueries({ queryKey: ['queries'] })
  qc.invalidateQueries({ queryKey: ['query', queryId] })
}

function settleShareToken(qc: QueryClient, queryId: number, vizId: number, token: string | null) {
  qc.setQueryData<MockQuery>(['query', queryId], (prev) =>
    prev
      ? {
          ...prev,
          visualizations: prev.visualizations.map((v) =>
            v.id === vizId ? { ...v, api_key: token ?? undefined } : v
          ),
        }
      : prev
  )
  qc.invalidateQueries({ queryKey: ['query', queryId] })
}

export function useCreateVisualization() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async ({
      queryId,
      ...vizData
    }: Partial<MockVisualization> & { queryId: number; idempotencyKey?: string }) => {
      if (USE_REAL_API) {
        return vizService.createVisualization({
          idempotency_key: vizData.idempotencyKey,
          query_id: queryId,
          type: vizData.type || 'TABLE',
          name: vizData.name || 'New Visualization',
          description: vizData.description || '',
          options: vizData.options || {},
        }) as Promise<MockVisualization>
      }
      const query = store.queries.find((q) => q.id === queryId)
      if (!query) throw new Error('Query not found')
      const now = new Date().toISOString()
      const viz: MockVisualization = {
        id: Date.now(),
        type: vizData.type || 'TABLE',
        name: vizData.name || 'New Visualization',
        description: vizData.description || '',
        options: vizData.options || {},
        created_at: now,
        updated_at: now,
      }
      store.updateQuery(queryId, {
        visualizations: [...query.visualizations, viz],
      })
      return viz
    },
    onSuccess: (_created, { queryId }) => invalidateOwningQuery(qc, queryId),
  })
}

export function useUpdateVisualization() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async ({
      queryId,
      vizId,
      ...updates
    }: Partial<MockVisualization> & { queryId: number; vizId: number }) => {
      if (USE_REAL_API) {
        await vizService.updateVisualization(vizId, {
          type: updates.type,
          name: updates.name,
          description: updates.description,
          options: updates.options,
        })
        return
      }
      const query = store.queries.find((q) => q.id === queryId)
      if (!query) throw new Error('Query not found')
      store.updateQuery(queryId, {
        visualizations: query.visualizations.map((v) =>
          v.id === vizId ? { ...v, ...updates, updated_at: new Date().toISOString() } : v
        ),
      })
      for (const dashboard of store.dashboards) {
        if (!dashboard.widgets.some((w) => w.visualization?.id === vizId)) continue
        store.updateDashboard(dashboard.id, {
          widgets: dashboard.widgets.map((w) =>
            w.visualization?.id === vizId
              ? { ...w, visualization: { ...w.visualization, ...updates } }
              : w
          ),
        })
      }
    },
    onSuccess: (_updated, { queryId }) => {
      invalidateOwningQuery(qc, queryId)
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['dashboards'] })
    },
  })
}

export function useShareVisualization() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      vizId,
      expiresAt,
    }: {
      vizId: number
      queryId: number
      expiresAt?: string | null
    }) => {
      if (!USE_REAL_API) requireBackend('Creating an embed link')
      return vizService.shareVisualization(vizId, expiresAt)
    },
    onSuccess: (result, { queryId, vizId }) =>
      settleShareToken(qc, queryId, vizId, result.api_key),
  })
}

export function useUnshareVisualization() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ vizId }: { vizId: number; queryId: number }) => {
      if (!USE_REAL_API) requireBackend('Revoking an embed link')
      return vizService.unshareVisualization(vizId)
    },
    onSuccess: (_result, { queryId, vizId }) => settleShareToken(qc, queryId, vizId, null),
  })
}

export function usePublicVisualization(
  token: string | null,
  opts: {
    refetchIntervalMs?: number | null
    parameters?: PublicParameters
  } = {}
) {
  const refetchInterval = usePublicPollInterval(opts.refetchIntervalMs ?? null)
  return useQuery({
    queryKey: ['public-visualization', token, canonicalParameters(opts.parameters)],
    enabled: !!token,
    retry: false,
    refetchInterval,
    queryFn: ({ signal }) =>
      token ? vizService.fetchPublicVisualization(token, { signal, parameters: opts.parameters }) : null,
  })
}

export function useDeleteVisualization() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async ({ queryId, vizId }: { queryId: number; vizId: number }) => {
      if (USE_REAL_API) {
        return vizService.deleteVisualization(vizId)
      }
      const query = store.queries.find((q) => q.id === queryId)
      if (!query) throw new Error('Query not found')
      store.updateQuery(queryId, {
        visualizations: query.visualizations.filter((v) => v.id !== vizId),
      })
    },
    onSuccess: (_deleted, { queryId }) => invalidateOwningQuery(qc, queryId),
  })
}
