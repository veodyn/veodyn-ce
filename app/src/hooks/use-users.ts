'use client'

import { useQuery } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { USE_REAL_API } from '@/services/redash/config'
import * as usersService from '@/services/redash/users'
import { required } from '@/lib/required'

export function useUsers(filter?: 'active' | 'pending' | 'disabled') {
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['users', filter],
    queryFn: () => {
      if (USE_REAL_API) {
        return usersService.list(filter)
      }
      let results = store.users
      if (filter === 'pending') results = results.filter((u) => u.is_invitation_pending)
      else if (filter === 'disabled') results = results.filter((u) => u.is_disabled)
      else results = results.filter((u) => !u.is_disabled && !u.is_invitation_pending)
      return { count: results.length, results }
    },
  })
}

export function useUser(id: number | undefined) {
  const store = useMockDataStore()
  return useQuery({
    queryKey: ['user', id],
    queryFn: () => {
      if (USE_REAL_API) {
        return usersService.get(required(id, 'the user id'))
      }
      return store.users.find((u) => u.id === id) ?? null
    },
    enabled: id !== undefined,
  })
}
