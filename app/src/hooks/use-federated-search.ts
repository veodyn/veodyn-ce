'use client'

import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useConfig } from '@/components/config/config-provider'
import { enabledFeatures } from '@/features'
import { federatedSearch } from '@/services/search/federated-search'
import type { SearchResultItem } from '@/services/search/types'

export function useFederatedSearch(
  query: string,
  tag?: string
): UseQueryResult<SearchResultItem[]> {
  const registry = enabledFeatures(useConfig())
  return useQuery({
    queryKey: ['search', query, tag ?? ''],
    queryFn: ({ signal }) => federatedSearch(query, { signal, tag: tag || undefined, registry }),
    enabled: query.trim().length > 0 || Boolean(tag),
  })
}
