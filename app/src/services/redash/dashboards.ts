import { redashApi, ApiError } from '@/services/api-client'
import { fetchAllPages } from '@/services/redash/paging'
import type { MockDashboard } from '@/lib/mock-data'
import { normalizeDashboard, normalizeWidget } from './normalize-dashboard'
import type { RedashDashboard, RedashPaginatedResponse } from './types'

export { normalizeDashboard, normalizeWidget }

function normalizePage(
  raw: RedashPaginatedResponse<RedashDashboard>
): RedashPaginatedResponse<MockDashboard> {
  return { ...raw, results: raw.results.map(normalizeDashboard) }
}

export interface DashboardListParams {
  page?: number
  pageSize?: number
  search?: string
  tags?: string[]
}

function listParams(params?: DashboardListParams) {
  return {
    page: params?.page ?? 1,
    page_size: params?.pageSize ?? 25,
    q: params?.search || undefined,
    tags: params?.tags?.length ? params.tags : undefined,
  }
}

export async function list(params?: DashboardListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashDashboard>>('dashboards', {
      params: listParams(params),
    })
  )
}

export async function search(
  q: string,
  opts?: { signal?: AbortSignal; tags?: string[]; pageSize?: number }
): Promise<RedashPaginatedResponse<MockDashboard>> {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashDashboard>>('dashboards', {
      params: listParams({ search: q, tags: opts?.tags, pageSize: opts?.pageSize }),
      signal: opts?.signal,
    })
  )
}

export async function listMy(params?: DashboardListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashDashboard>>('dashboards/my', {
      params: listParams(params),
    })
  )
}

export async function listAll(params?: Omit<DashboardListParams, 'page' | 'pageSize'>) {
  return fetchAllPages((page, pageSize) =>
    list({ ...params, page, pageSize }) as Promise<RedashPaginatedResponse<MockDashboard>>
  )
}

export async function listAllMy() {
  return fetchAllPages((page, pageSize) =>
    listMy({ page, pageSize }) as Promise<RedashPaginatedResponse<MockDashboard>>
  )
}

export async function listAllFavorites() {
  return fetchAllPages((page, pageSize) =>
    listFavorites({ page, pageSize }) as Promise<RedashPaginatedResponse<MockDashboard>>
  )
}

export async function listFavorites(params?: DashboardListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashDashboard>>(
      'dashboards/favorites',
      { params: listParams(params) }
    )
  )
}

export async function listArchived(params?: DashboardListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashDashboard>>('dashboards/archive', {
      params: listParams(params),
    })
  )
}

export async function listAllArchived() {
  return fetchAllPages((page, pageSize) =>
    listArchived({ page, pageSize }) as Promise<RedashPaginatedResponse<MockDashboard>>
  )
}

export async function unarchive(id: number): Promise<MockDashboard> {
  return update(id, { is_archived: false })
}

export async function get(id: number): Promise<MockDashboard | null> {
  try {
    return normalizeDashboard(await redashApi.get<RedashDashboard>(`dashboards/${id}`))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function create(data: { name: string; idempotency_key?: string }): Promise<MockDashboard> {
  const raw = await redashApi.post<RedashDashboard>('dashboards', {
    name: data.name,
    ...(data.idempotency_key ? { idempotency_key: data.idempotency_key } : {}),
  })
  return update(raw.id, { is_draft: false })
}

export async function update(
  id: number,
  changes: Partial<MockDashboard>,
  expectedUpdatedAt?: string
): Promise<MockDashboard> {
  const rest = { ...changes }
  delete rest.widgets
  const body = expectedUpdatedAt === undefined ? rest : { ...rest, expected_updated_at: expectedUpdatedAt }
  return normalizeDashboard(
    await redashApi.post<RedashDashboard>(`dashboards/${id}`, body)
  )
}

export async function archive(id: number): Promise<void> {
  await redashApi.delete(`dashboards/${id}`)
}

export async function share(
  id: number,
  expiresAt?: string | null
): Promise<{ public_url: string; api_key: string }> {
  return redashApi.post<{ public_url: string; api_key: string }>(
    `dashboards/${id}/share`,
    expiresAt ? { expires_at: expiresAt } : undefined
  )
}

export async function unshare(id: number): Promise<void> {
  await redashApi.delete(`dashboards/${id}/share`)
}

export async function getPublic(token: string): Promise<MockDashboard | null> {
  try {
    return normalizeDashboard(
      await redashApi.get<RedashDashboard>(`dashboards/public/${token}`)
    )
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}
