'use client'

import { useQuery } from '@tanstack/react-query'
import { redashApi } from '@/services/api-client'
import { USE_REAL_API } from '@/services/redash/config'
import { useMockDataStore } from '@/stores/mock-data-store'

export interface Group {
  id: number
  name: string
  type: string
}

export function useGroups() {
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['groups'],
    queryFn: async (): Promise<Group[]> => {
      if (USE_REAL_API) {
        const groups = await redashApi.get<Group[]>('groups')
        return groups.map(({ id, name, type }) => ({ id, name, type }))
      }
      return store.groups.map(({ id, name, type }) => ({ id, name, type }))
    },
  })
}

export function groupNames(ids: number[], groups: Group[] | undefined): string[] {
  const byId = new Map((groups ?? []).map((group) => [group.id, group.name]))
  return ids.map((id) => byId.get(id) ?? `#${id}`)
}
