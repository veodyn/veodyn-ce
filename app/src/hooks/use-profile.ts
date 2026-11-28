'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import { useMockDataStore } from '@/stores/mock-data-store'
import { useAuthStore } from '@/stores/auth-store'
import { USE_REAL_API } from '@/services/redash/config'
import { redashApi } from '@/services/api-client'
import { required } from '@/lib/required'
import type { MockUser } from '@/lib/mock-data'
import type { RedashGroup, RedashUserDetail } from '@/components/users/user-detail-types'

function fromMock(user: MockUser): RedashUserDetail {
  return {
    ...user,
    profile_image_url: user.profile_image_url || null,
    disabled_at: user.is_disabled ? user.updated_at : null,
  }
}

export function useProfile() {
  const currentUser = useAuthStore((s) => s.currentUser)
  const store = useMockDataStore()
  const userId = currentUser?.id

  return useQuery({
    queryKey: ['profile', userId],
    queryFn: async (): Promise<RedashUserDetail | null> => {
      if (USE_REAL_API) {
        return redashApi.get<RedashUserDetail>(`users/${userId}`)
      }
      const found = store.users.find((u) => u.id === userId)
      return found ? fromMock(found) : null
    },
    enabled: userId !== undefined,
  })
}

export function useProfileGroups() {
  const currentUser = useAuthStore((s) => s.currentUser)
  const store = useMockDataStore()
  const userId = currentUser?.id

  return useQuery({
    queryKey: ['profile', 'groups', userId],
    queryFn: async (): Promise<RedashGroup[]> => {
      if (USE_REAL_API) {
        return redashApi.get<RedashGroup[]>('groups')
      }
      const mine = store.users.find((u) => u.id === userId)?.groups ?? []
      return store.groups
        .filter((group) => mine.includes(group.id))
        .map(({ id, name, type }) => ({ id, name, type }))
    },
    enabled: userId !== undefined,
  })
}

function mockUserAfter(id: number, updates: Partial<MockUser>): RedashUserDetail {
  useMockDataStore.getState().updateUser(id, { ...updates, updated_at: new Date().toISOString() })
  const updated = useMockDataStore.getState().users.find((u) => u.id === id)
  return fromMock(required(updated, 'the updated user'))
}

export function useSaveAccount(userId: number) {
  return useMutation({
    mutationFn: async (fields: { name: string; email: string }): Promise<RedashUserDetail> => {
      if (USE_REAL_API) {
        return redashApi.post<RedashUserDetail>(`users/${userId}`, fields)
      }
      return mockUserAfter(userId, fields)
    },
  })
}

export function useRegenerateApiKey(userId: number) {
  return useMutation({
    mutationFn: async (): Promise<RedashUserDetail> => {
      if (USE_REAL_API) {
        return redashApi.post<RedashUserDetail>(`users/${userId}/regenerate_api_key`)
      }
      const suffix = Math.random().toString(36).slice(2, 10)
      return mockUserAfter(userId, { api_key: `mock-api-key-${userId}-${suffix}` })
    },
  })
}

export function useChangePassword(userId: number) {
  return useMutation({
    mutationFn: async (fields: { oldPassword: string; newPassword: string }): Promise<void> => {
      if (USE_REAL_API) {
        await redashApi.post(`users/${userId}`, {
          old_password: fields.oldPassword,
          password: fields.newPassword,
        })
        return
      }
    },
  })
}
