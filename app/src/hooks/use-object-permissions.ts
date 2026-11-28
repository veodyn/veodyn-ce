'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { USE_REAL_API } from '@/services/redash/config'
import {
  fetchAcl,
  grantAccess,
  revokeAccess,
  GRANTED_ACCESS_TYPE,
  type AccessType,
  type AclObjectType,
} from '@/services/redash/permissions'
import { useMockDataStore } from '@/stores/mock-data-store'

export interface AccessGrant {
  user: { id: number; name: string; email: string }
  accessTypes: AccessType[]
}

export function useObjectPermissions(objectType: AclObjectType, objectId: number, enabled = true) {
  const grantedIds = useMockDataStore((s) => s.accessGrants[objectType][objectId])
  const mockUsers = useMockDataStore((s) => s.users)

  return useQuery<AccessGrant[]>({
    queryKey: ['acl', objectType, objectId, grantedIds ?? []],
    queryFn: async ({ signal }) => {
      if (!USE_REAL_API) {
        return (grantedIds ?? []).flatMap((id) => {
          const user = mockUsers.find((u) => u.id === id)
          return user
            ? [{ user: { id, name: user.name, email: user.email }, accessTypes: [GRANTED_ACCESS_TYPE] }]
            : []
        })
      }

      const acl = await fetchAcl(objectType, objectId, { signal })
      const byUser = new Map<number, AccessGrant>()
      for (const [accessType, grantees] of Object.entries(acl)) {
        for (const grantee of grantees ?? []) {
          const existing = byUser.get(grantee.id)
          if (existing) {
            existing.accessTypes.push(accessType as AccessType)
          } else {
            byUser.set(grantee.id, {
              user: { id: grantee.id, name: grantee.name, email: grantee.email },
              accessTypes: [accessType as AccessType],
            })
          }
        }
      }
      return [...byUser.values()]
    },
    enabled: enabled && Number.isFinite(objectId),
  })
}

export function useGrantAccess(objectType: AclObjectType, objectId: number) {
  const qc = useQueryClient()
  const store = useMockDataStore()

  return useMutation({
    mutationFn: async (userId: number) => {
      if (!USE_REAL_API) {
        store.grantAccess(objectType, objectId, userId)
        return
      }
      await grantAccess(objectType, objectId, userId, GRANTED_ACCESS_TYPE)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['acl', objectType, objectId] }),
  })
}

export function useRevokeAccess(objectType: AclObjectType, objectId: number) {
  const qc = useQueryClient()
  const store = useMockDataStore()

  return useMutation({
    mutationFn: async (grant: AccessGrant) => {
      if (!USE_REAL_API) {
        store.revokeAccess(objectType, objectId, grant.user.id)
        return
      }
      for (const accessType of grant.accessTypes) {
        await revokeAccess(objectType, objectId, grant.user.id, accessType)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['acl', objectType, objectId] }),
  })
}
