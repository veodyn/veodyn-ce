import { redashApi, ApiError } from '@/services/api-client'
import { fetchAllPages } from '@/services/redash/paging'
import type { MockQuery } from '@/lib/mock-data'
import { normalizeQuery } from './normalize-query'
import type { RedashPaginatedResponse, RedashQuery } from './types'

export { normalizeQuery }

function normalizePage(
  raw: RedashPaginatedResponse<RedashQuery>
): RedashPaginatedResponse<MockQuery> {
  return { ...raw, results: raw.results.map(normalizeQuery) }
}

export interface QueryListParams {
  page?: number
  pageSize?: number
  search?: string
  tags?: string[]
  order?: string
}

function listParams(params?: QueryListParams) {
  return {
    page: params?.page ?? 1,
    page_size: params?.pageSize ?? 25,
    q: params?.search || undefined,
    tags: params?.tags?.length ? params.tags : undefined,
    order: params?.order,
  }
}

export async function listAll(params?: Omit<QueryListParams, 'page' | 'pageSize'>) {
  return fetchAllPages((page, pageSize) =>
    list({ ...params, page, pageSize }) as Promise<RedashPaginatedResponse<MockQuery>>
  )
}

export async function listAllMy() {
  return fetchAllPages((page, pageSize) =>
    listMy({ page, pageSize }) as Promise<RedashPaginatedResponse<MockQuery>>
  )
}

export async function listAllFavorites() {
  return fetchAllPages((page, pageSize) =>
    listFavorites({ page, pageSize }) as Promise<RedashPaginatedResponse<MockQuery>>
  )
}

export async function listAllArchived() {
  return fetchAllPages((page, pageSize) =>
    listArchived({ page, pageSize }) as Promise<RedashPaginatedResponse<MockQuery>>
  )
}

export async function list(params?: QueryListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashQuery>>('queries', {
      params: listParams(params),
    })
  )
}

export async function search(
  q: string,
  opts?: { signal?: AbortSignal; tags?: string[]; order?: string }
): Promise<RedashPaginatedResponse<MockQuery>> {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashQuery>>('queries', {
      params: listParams({ search: q, tags: opts?.tags, order: opts?.order }),
      signal: opts?.signal,
    })
  )
}

export async function listMy(params?: QueryListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashQuery>>('queries/my', {
      params: listParams(params),
    })
  )
}

export async function listFavorites(params?: QueryListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashQuery>>('queries/favorites', {
      params: listParams(params),
    })
  )
}

export async function listArchived(params?: QueryListParams) {
  return normalizePage(
    await redashApi.get<RedashPaginatedResponse<RedashQuery>>('queries/archive', {
      params: listParams(params),
    })
  )
}

export async function listRecent(): Promise<{ count: number; results: MockQuery[] }> {
  const results = await redashApi.get<RedashQuery[]>('queries/recent')
  return { count: results.length, results: results.map(normalizeQuery) }
}

export async function get(id: number): Promise<MockQuery | null> {
  try {
    return normalizeQuery(await redashApi.get<RedashQuery>(`queries/${id}`))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export type CreateQueryData = Partial<MockQuery> & { idempotency_key?: string }

export async function create(data: CreateQueryData): Promise<MockQuery> {
  const raw = await redashApi.post<RedashQuery>('queries', {
    name: data.name || 'New Query',
    description: data.description || '',
    query: data.query || '',
    data_source_id: data.data_source_id,
    tags: data.tags || [],
    is_draft: data.is_draft ?? true,
    schedule: data.schedule ?? null,
    options: data.options ?? { parameters: [] },
    ...(data.idempotency_key ? { idempotency_key: data.idempotency_key } : {}),
  })
  if (data.is_draft === false) return update(raw.id, { is_draft: false })
  return normalizeQuery(raw)
}

export async function update(
  id: number,
  changes: Partial<MockQuery>
): Promise<MockQuery> {
  return normalizeQuery(await redashApi.post<RedashQuery>(`queries/${id}`, changes))
}

export async function archive(id: number): Promise<void> {
  await redashApi.delete(`queries/${id}`)
}

export async function unarchive(id: number): Promise<MockQuery> {
  return update(id, { is_archived: false })
}

export async function regenerateApiKey(id: number): Promise<MockQuery> {
  return normalizeQuery(await redashApi.post<RedashQuery>(`queries/${id}/regenerate_api_key`))
}

export async function fork(id: number): Promise<MockQuery> {
  return normalizeQuery(await redashApi.post<RedashQuery>(`queries/${id}/fork`))
}
