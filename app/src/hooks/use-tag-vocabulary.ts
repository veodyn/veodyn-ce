'use client'

import { useQuery } from '@tanstack/react-query'
import { useShallow } from 'zustand/react/shallow'
import { USE_REAL_API } from '@/services/redash/config'
import { useMockDataStore } from '@/stores/mock-data-store'
import { storeCollections } from '@/stores/mock-data-hydration'
import { countTags, mergeTagCounts, type TagSuggestion } from '@/lib/tags'
import * as tagsService from '@/services/tags/client'

const STALE_TIME = 10 * 60 * 1000

const EMPTY: TagSuggestion[] = []

async function fetchMergedVocabulary(signal?: AbortSignal): Promise<TagSuggestion[]> {
  const settled = await Promise.allSettled([
    tagsService.fetchRedashTagVocabulary('queries', { signal }),
    tagsService.fetchRedashTagVocabulary('dashboards', { signal }),
    tagsService.fetchTagVocabulary({ signal }),
  ])
  return mergeTagCounts(settled.map((r) => (r.status === 'fulfilled' ? r.value : EMPTY)))
}

export function useTagVocabulary() {
  const collections = useMockDataStore(useShallow(storeCollections))

  return useQuery({
    queryKey: ['tag-vocabulary'],
    staleTime: STALE_TIME,
    placeholderData: EMPTY,
    queryFn: async ({ signal }) =>
      USE_REAL_API ? fetchMergedVocabulary(signal) : mergeTagCounts(collections.map(countTags)),
  })
}
