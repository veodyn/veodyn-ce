import { AppError, ErrorIds } from '@/lib/errorIds'
import { SEARCH_SOURCES } from '@/services/search/sources'
import type { SearchSource } from '@/services/search/types'
import { FEATURES } from './generated-registry'
import { featureList } from './index'
import type { FeatureDescriptor, SearchSourceFactory } from './types'

type SearchContributor = FeatureDescriptor & { searchSource: SearchSourceFactory }

const resolved = new WeakMap<Record<string, FeatureDescriptor>, Promise<SearchSource[]>>()

function contributorsIn(registry: Record<string, FeatureDescriptor>): SearchContributor[] {
  return featureList(registry).filter(
    (feature): feature is SearchContributor => feature.searchSource !== undefined
  )
}

async function loadContributions(
  registry: Record<string, FeatureDescriptor>
): Promise<{ sources: SearchSource[]; failed: boolean }> {
  const contributors = contributorsIn(registry)
  const settled = await Promise.allSettled(contributors.map((feature) => feature.searchSource()))

  const sources: SearchSource[] = []
  let failed = false
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      sources.push(result.value)
      return
    }
    failed = true
    const error = new AppError(
      ErrorIds.SEARCH_SOURCE_UNAVAILABLE,
      "A feature's search source could not be loaded and was skipped",
      { feature: contributors[index].id, reason: String(result.reason) }
    )
    console.error(error.toLogLine())
  })
  return { sources, failed }
}

export function assembleSearchSources(
  registry: Record<string, FeatureDescriptor> = FEATURES
): Promise<SearchSource[]> {
  const cached = resolved.get(registry)
  if (cached) return cached

  const assembling = loadContributions(registry).then(({ sources, failed }) => {
    if (failed) resolved.delete(registry)
    return [...SEARCH_SOURCES, ...sources]
  })
  resolved.set(registry, assembling)
  return assembling
}
