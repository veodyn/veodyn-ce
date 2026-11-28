'use client'

import { useQuery } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { useAuthStore } from '@/stores/auth-store'
import { USE_REAL_API } from '@/services/redash/config'
import * as queriesService from '@/services/redash/queries'
import type { MockQuery } from '@/lib/mock-data'
import { narrowPage } from '@/lib/list-filter'
import { required } from '@/lib/required'

export * from './use-query-mutations'

function isListedFor(query: MockQuery, currentUserId: number | undefined): boolean {
  return !query.is_draft || query.user.id === currentUserId
}

export function useQueries(params?: { page?: number; search?: string; tags?: string[] }) {
  const store = useMockDataStore()
  const currentUserId = useAuthStore((s) => s.currentUser?.id)
  return useQuery({
    queryKey: ['queries', params, currentUserId],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.list(params)
      }
      let results = store.queries.filter((q) => !q.is_archived && isListedFor(q, currentUserId))
      if (params?.search) {
        const s = params.search.toLowerCase()
        results = results.filter(
          (q) => q.name.toLowerCase().includes(s) || q.description.toLowerCase().includes(s)
        )
      }
      const tags = params?.tags
      if (tags?.length) {
        results = results.filter((q) => tags.some((t) => q.tags.includes(t)))
      }
      return { count: results.length, page: params?.page ?? 1, page_size: 25, results }
    },
  })
}

export function useMyQueries(params?: { search?: string }) {
  const search = params?.search
  const store = useMockDataStore()
  const currentUserId = useAuthStore((s) => s.currentUser?.id)
  return useQuery({
    queryKey: ['queries', 'my', currentUserId],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.listAllMy()
      }
      const results = store.queries.filter(
        (q) => q.user.id === currentUserId && !q.is_archived
      )
      return { count: results.length, results, truncated: false }
    },
    select: (page) => narrowPage(page, search, (q) => [q.name, q.description]),
  })
}

export function useFavoriteQueries(params?: { search?: string }) {
  const search = params?.search
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['queries', 'favorites', 'all'],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.listAllFavorites()
      }
      const results = store.queries.filter((q) => q.is_favorite && !q.is_archived)
      return { count: results.length, results, truncated: false }
    },
    select: (page) => narrowPage(page, search, (q) => [q.name, q.description]),
  })
}

export function useAllQueries(params?: { search?: string; tags?: string[] }) {
  const store = useMockDataStore()
  const currentUserId = useAuthStore((s) => s.currentUser?.id)
  const search = params?.search
  const tags = params?.tags
  return useQuery({
    queryKey: ['queries', 'all', search, tags, currentUserId],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.listAll({ search, tags })
      }
      let results = store.queries.filter((q) => !q.is_archived && isListedFor(q, currentUserId))
      if (search) {
        const needle = search.toLowerCase()
        results = results.filter(
          (q) =>
            q.name.toLowerCase().includes(needle) ||
            q.description.toLowerCase().includes(needle)
        )
      }
      if (tags?.length) {
        results = results.filter((q) => tags.some((t) => q.tags.includes(t)))
      }
      return { count: results.length, results, truncated: false }
    },
  })
}

export function useArchivedQueries(params?: { search?: string }) {
  const search = params?.search
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['queries', 'archive'],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.listAllArchived()
      }
      const results = store.queries.filter((q) => q.is_archived)
      return { count: results.length, results, truncated: false }
    },
    select: (page) => narrowPage(page, search, (q) => [q.name, q.description]),
  })
}

export function useQueryById(id: number | undefined) {
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['query', id],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.get(required(id, 'the query id'))
      }
      return store.queries.find((q) => q.id === id) ?? null
    },
    enabled: id !== undefined,
  })
}

export function useRecentQueries() {
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['queries', 'recent'],
    queryFn: () => {
      if (USE_REAL_API) {
        return queriesService.listRecent()
      }
      const results = [...store.queries]
        .filter((q) => !q.is_archived)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(0, 20)
      return { count: results.length, results }
    },
  })
}
