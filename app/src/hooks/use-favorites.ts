'use client'

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { favoritableKinds, isRedashFavoriteType, type RedashFavoriteType } from '@/features/favorite-kinds'
import { useMockDataStore } from '@/stores/mock-data-store'
import { useToast } from '@/components/shared/toast-provider'
import { withFixtureFallback, isBackendUnconfigured } from '@/lib/backend-fallback'
import { withFavorite, withVeodynFavorite, type VeodynFavoriteIds } from '@/lib/favorite-cache'
import { USE_REAL_API } from '@/services/redash/config'
import { setFavorite } from '@/services/redash/favorites'
import * as veodynFavorites from '@/services/favorites/client'

export type FavoriteType = string

const REDASH_CACHE: Record<
  RedashFavoriteType,
  { listPrefix: QueryKey; detail: (id: number) => QueryKey }
> = {
  queries: { listPrefix: ['queries'], detail: (id) => ['query', id] },
  dashboards: { listPrefix: ['dashboards'], detail: (id) => ['dashboard', id] },
}

export const FAVORITES_KEY = ['veodyn-favorites'] as const

export function useVeodynFavorites() {
  useMockDataStore((s) => s.favorites)
  const fixture = () => {
    const stored = useMockDataStore.getState().favorites.sidecar
    const seeded: VeodynFavoriteIds = {}
    for (const kind of favoritableKinds()) seeded[kind] = [...(stored[kind] ?? [])]
    return seeded
  }
  return useQuery({
    queryKey: FAVORITES_KEY,
    queryFn: async ({ signal }) =>
      USE_REAL_API
        ? withFixtureFallback(() => veodynFavorites.fetchFavorites({ signal }), fixture)
        : fixture(),
  })
}

interface ToggleVars {
  type: FavoriteType
  id: number | string
  favorite?: boolean
}

export function useToggleFavorite() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  const toast = useToast()
  return useMutation({
    mutationFn: async ({ type, id, favorite }: ToggleVars) => {
      if (!isRedashFavoriteType(type)) {
        if (USE_REAL_API) {
          if (favorite === undefined) {
            throw new Error('favorite target state is required with a real backend')
          }
          try {
            return await veodynFavorites.setFavorite(type, String(id), favorite)
          } catch (error) {
            if (!isBackendUnconfigured(error)) throw error
          }
        }
        store.toggleVeodynFavorite(type, String(id))
        return
      }

      if (USE_REAL_API) {
        if (favorite === undefined) {
          throw new Error('favorite target state is required with a real backend')
        }
        return setFavorite(type, Number(id), favorite)
      }
      store.toggleFavorite(type, Number(id))
    },

    onMutate: async ({ type, id, favorite }: ToggleVars) => {
      if (favorite === undefined) return { restore: () => {} }

      if (!isRedashFavoriteType(type)) {
        await qc.cancelQueries({ queryKey: FAVORITES_KEY })
        const previous = qc.getQueryData<VeodynFavoriteIds>(FAVORITES_KEY)
        qc.setQueryData<VeodynFavoriteIds | undefined>(FAVORITES_KEY, (current) =>
          withVeodynFavorite(current, type, String(id), favorite)
        )
        return {
          restore: () => {
            if (previous) qc.setQueryData(FAVORITES_KEY, previous)
          },
        }
      }

      const { listPrefix, detail } = REDASH_CACHE[type]
      const numericId = Number(id)
      await Promise.all([
        qc.cancelQueries({ queryKey: listPrefix }),
        qc.cancelQueries({ queryKey: detail(numericId) }),
      ])
      const previousLists = qc.getQueriesData({ queryKey: listPrefix })
      const previousDetail = qc.getQueryData(detail(numericId))
      qc.setQueriesData({ queryKey: listPrefix }, (data: unknown) =>
        withFavorite(data, numericId, favorite)
      )
      qc.setQueryData(detail(numericId), (data: unknown) =>
        withFavorite(data, numericId, favorite)
      )
      return {
        restore: () => {
          for (const [key, data] of previousLists) qc.setQueryData(key, data)
          if (previousDetail !== undefined) qc.setQueryData(detail(numericId), previousDetail)
        },
      }
    },

    onError: (_error, vars, context) => {
      context?.restore()
      invalidateFavorite(qc, vars)
      toast.error(
        vars.favorite
          ? 'Could not add that to your favorites.'
          : 'Could not remove that from your favorites.'
      )
    },

    onSuccess: (_data, vars) => invalidateFavorite(qc, vars),
  })
}

function invalidateFavorite(qc: ReturnType<typeof useQueryClient>, vars: ToggleVars) {
  if (!isRedashFavoriteType(vars.type)) {
    qc.invalidateQueries({ queryKey: FAVORITES_KEY })
    return
  }
  qc.invalidateQueries({ queryKey: ['queries'] })
  qc.invalidateQueries({ queryKey: ['dashboards'] })
  qc.invalidateQueries({
    queryKey: [vars.type === 'queries' ? 'query' : 'dashboard', vars.id],
  })
}
