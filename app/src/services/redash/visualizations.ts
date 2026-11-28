import { redashApi } from '@/services/api-client'
import {
  publicParameterSearch,
  readPublicResponse,
  type PublicParameters,
  type PublicVisualizationResult,
} from '@veodyn/viz/embed/public-request'
import type { RedashVisualization } from './types'

export async function fetchPublicVisualization(
  token: string,
  opts: { signal?: AbortSignal; parameters?: PublicParameters } = {}
): Promise<PublicVisualizationResult | null> {
  const url = `/api/public/visualizations/${encodeURIComponent(token)}${publicParameterSearch(opts.parameters)}`
  const response = await fetch(url, {
    credentials: 'omit',
    signal: opts.signal,
    headers: { accept: 'application/json' },
  })
  return readPublicResponse(response).catch(() => null)
}

export function createVisualization(data: {
  query_id: number
  type: string
  name: string
  description?: string
  options: Record<string, unknown>
  idempotency_key?: string
}): Promise<RedashVisualization> {
  return redashApi.post<RedashVisualization>('visualizations', data)
}

export function updateVisualization(
  id: number,
  changes: {
    type?: string
    name?: string
    description?: string
    options?: Record<string, unknown>
  },
  expectedUpdatedAt?: string
): Promise<RedashVisualization> {
  const body = expectedUpdatedAt === undefined ? changes : { ...changes, expected_updated_at: expectedUpdatedAt }
  return redashApi.post<RedashVisualization>(`visualizations/${id}`, body)
}

export async function deleteVisualization(id: number, expectedUpdatedAt?: string): Promise<void> {
  await redashApi.delete(
    `visualizations/${id}`,
    expectedUpdatedAt === undefined ? undefined : { params: { expected_updated_at: expectedUpdatedAt } }
  )
}

export function shareVisualization(
  id: number,
  expiresAt?: string | null
): Promise<{ public_url: string; api_key: string }> {
  return redashApi.post<{ public_url: string; api_key: string }>(
    `visualizations/${id}/share`,
    expiresAt ? { expires_at: expiresAt } : {}
  )
}

export async function unshareVisualization(id: number): Promise<void> {
  await redashApi.delete(`visualizations/${id}/share`)
}
