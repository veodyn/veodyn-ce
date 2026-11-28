import type { RedashPaginatedResponse } from '@/services/redash/types'

export const FULL_PAGE_SIZE = 100

export const MAX_PAGES = 20

export interface FullList<T> {
  count: number
  results: T[]
  truncated: boolean
}

export async function fetchAllPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<RedashPaginatedResponse<T>>
): Promise<FullList<T>> {
  const results: T[] = []
  let count = 0

  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await fetchPage(page, FULL_PAGE_SIZE)
    results.push(...body.results)
    count = typeof body.count === 'number' ? body.count : results.length
    if (body.results.length < FULL_PAGE_SIZE) {
      return { count: results.length, results, truncated: false }
    }

    if (count > 0 && results.length === count) {
      return { count: results.length, results, truncated: false }
    }
  }

  return { count: Math.max(count, results.length), results, truncated: true }
}
