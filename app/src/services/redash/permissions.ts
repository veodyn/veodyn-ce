import { redashApi } from '@/services/api-client'
import type { RedashUserRef } from './types'

export type AccessType = 'view' | 'modify' | 'delete'

export const GRANTED_ACCESS_TYPE: AccessType = 'modify'

export type AclObjectType = 'queries' | 'dashboards'

export type AclResponse = Partial<Record<AccessType, RedashUserRef[]>>

export async function fetchAcl(
  objectType: AclObjectType,
  objectId: number,
  opts?: { signal?: AbortSignal }
): Promise<AclResponse> {
  return redashApi.get<AclResponse>(`${objectType}/${objectId}/acl`, { signal: opts?.signal })
}

export async function grantAccess(
  objectType: AclObjectType,
  objectId: number,
  userId: number,
  accessType: AccessType = GRANTED_ACCESS_TYPE
): Promise<void> {
  await redashApi.post(`${objectType}/${objectId}/acl`, {
    access_type: accessType,
    user_id: userId,
  })
}

export async function revokeAccess(
  objectType: AclObjectType,
  objectId: number,
  userId: number,
  accessType: AccessType = GRANTED_ACCESS_TYPE
): Promise<void> {
  await redashApi.delete(`${objectType}/${objectId}/acl`, {
    data: { access_type: accessType, user_id: userId },
  })
}
