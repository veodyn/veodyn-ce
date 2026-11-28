import { describe, expect, it, vi } from 'vitest'
import { fetchAllPages, FULL_PAGE_SIZE, MAX_PAGES } from '@/services/redash/paging'

function page(results: number[], count: number, pageNumber: number) {
  return { count, page: pageNumber, page_size: FULL_PAGE_SIZE, results }
}

function rows(from: number, howMany: number): number[] {
  return Array.from({ length: howMany }, (_, i) => from + i)
}

describe('fetchAllPages', () => {
  it('returns a single short page without asking for another', async () => {
    const fetchPage = vi.fn(async (p: number) => page(rows(1, 3), 3, p))

    const result = await fetchAllPages(fetchPage)

    expect(result).toEqual({ count: 3, results: [1, 2, 3], truncated: false })
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('keeps going until it has the row the first page left out', async () => {
    const fetchPage = vi.fn(async (p: number) =>
      p === 1 ? page(rows(1, FULL_PAGE_SIZE), FULL_PAGE_SIZE + 1, p) : page([999], FULL_PAGE_SIZE + 1, p)
    )

    const result = await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(result.results).toHaveLength(FULL_PAGE_SIZE + 1)
    expect(result.results.at(-1)).toBe(999)
    expect(result.truncated).toBe(false)
  })

  it('asks for the page size it means to read', async () => {
    const fetchPage = vi.fn(async (p: number) => page([], 0, p))

    await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledWith(1, FULL_PAGE_SIZE)
  })

  it('stops on a short page even when the count claims there is more', async () => {
    const fetchPage = vi.fn(async (p: number) => page(rows(1, 2), 9999, p))

    const result = await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(result.results).toEqual([1, 2])
    expect(result.count).toBe(2)
  })

  it('keeps reading past an under-reported count rather than stopping early', async () => {
    const fetchPage = vi.fn(async (p: number) =>
      p === 1 ? page(rows(1, FULL_PAGE_SIZE), 2, p) : page([999], 2, p)
    )

    const result = await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(result.results).toHaveLength(FULL_PAGE_SIZE + 1)
    expect(result.count).toBe(FULL_PAGE_SIZE + 1)
  })

  it('stops on a full last page when the count says that is all there is', async () => {
    const fetchPage = vi.fn(async (p: number) => {
      if (p > 1) throw new Error('Page is out of range')
      return page(rows(1, FULL_PAGE_SIZE), FULL_PAGE_SIZE, p)
    })

    const result = await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(result.results).toHaveLength(FULL_PAGE_SIZE)
    expect(result.count).toBe(FULL_PAGE_SIZE)
    expect(result.truncated).toBe(false)
  })

  it('gives up at the page cap and says the answer is partial', async () => {
    const fetchPage = vi.fn(async (p: number) =>
      page(rows(1, FULL_PAGE_SIZE), FULL_PAGE_SIZE * 1000, p)
    )

    const result = await fetchAllPages(fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(MAX_PAGES)
    expect(result.truncated).toBe(true)
  })

  it('survives a backend that omits the count', async () => {
    const fetchPage = vi.fn(async (p: number) => ({
      page: p,
      page_size: FULL_PAGE_SIZE,
      results: [1, 2],
    }))

    const result = await fetchAllPages(fetchPage as never)

    expect(result).toEqual({ count: 2, results: [1, 2], truncated: false })
  })
})
