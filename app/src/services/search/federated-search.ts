import type { FeatureDescriptor } from '@/features'
import { assembleSearchSources } from '@/features/search-sources'
import { AppError, ErrorIds } from '@/lib/errorIds'
import type { SearchResultItem, SearchSource } from './types'

function isAbortRejection(reason: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted) return true
  return (
    typeof reason === 'object' &&
    reason !== null &&
    'name' in reason &&
    (reason as { name?: unknown }).name === 'AbortError'
  )
}

export async function federatedSearch(
  query: string,
  ctx: {
    signal?: AbortSignal
    sources?: SearchSource[]
    tag?: string
    registry?: Record<string, FeatureDescriptor>
  } = {}
): Promise<SearchResultItem[]> {
  const sources = ctx.sources ?? (await assembleSearchSources(ctx.registry))
  const settled = await Promise.allSettled(
    sources.map((source) => source.search(query, { signal: ctx.signal, tag: ctx.tag }))
  )

  const items: SearchResultItem[] = []
  let failureCount = 0
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      items.push(...result.value)
      return
    }
    if (isAbortRejection(result.reason, ctx.signal)) {
      return
    }
    const source = sources[index]
    const error = new AppError(
      ErrorIds.SEARCH_SOURCE_FAILED,
      'A search source failed and was skipped',
      { source: source.type, reason: String(result.reason) }
    )
    console.error(error.toLogLine())
    failureCount += 1
  })

  if (items.length === 0 && failureCount > 0) {
    throw new AppError(ErrorIds.SEARCH_SOURCE_FAILED, 'All search sources failed', {
      query,
      failureCount,
    })
  }

  return items
}
