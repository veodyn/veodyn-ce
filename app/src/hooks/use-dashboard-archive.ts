'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { USE_REAL_API } from '@/services/redash/config'
import * as dashboardsService from '@/services/redash/dashboards'
import { narrowPage } from '@/lib/list-filter'

export function useArchiveDashboard() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (id: number) => {
      if (USE_REAL_API) {
        return dashboardsService.archive(id)
      }
      store.updateDashboard(id, { is_archived: true })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboards'] }),
  })
}

export function useArchivedDashboards(params?: { search?: string }) {
  const search = params?.search
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['dashboards', 'archive'],
    queryFn: () => {
      if (USE_REAL_API) {
        return dashboardsService.listAllArchived()
      }
      const results = store.dashboards.filter((d) => d.is_archived)
      return { count: results.length, results, truncated: false }
    },
    select: (page) => narrowPage(page, search, (d) => [d.name]),
  })
}

export function useUnarchiveDashboard() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (id: number) => {
      if (USE_REAL_API) {
        return dashboardsService.unarchive(id)
      }
      store.updateDashboard(id, { is_archived: false })
    },
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ['dashboards'] })
      qc.invalidateQueries({ queryKey: ['dashboard', id] })
    },
  })
}
