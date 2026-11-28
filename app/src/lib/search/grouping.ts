import { featureSearchTypes, type FeatureSearchType } from '@/features'
import {
  CORE_SEARCH_SOURCE_TYPES,
  type SearchResultItem,
  type SearchSourceType,
} from '@/services/search/types'

export const GROUP_CAP = 5

function searchTypeOrder(searchTypes: FeatureSearchType[]): string[] {
  return [...CORE_SEARCH_SOURCE_TYPES, ...searchTypes.map((searchType) => searchType.type)]
}

export type SearchTypeCounts = Record<string, number>

export interface SearchGroup {
  type: SearchSourceType
  items: SearchResultItem[]
  total: number
  truncated: boolean
}

export function countByType(
  results: SearchResultItem[],
  searchTypes: FeatureSearchType[] = featureSearchTypes()
): SearchTypeCounts {
  const counts = Object.fromEntries(
    searchTypeOrder(searchTypes).map((type) => [type, 0])
  ) as SearchTypeCounts
  for (const item of results) counts[item.type] = (counts[item.type] ?? 0) + 1
  return counts
}

export function capGroup(
  type: SearchSourceType,
  items: SearchResultItem[],
  cap: number = GROUP_CAP
): SearchGroup {
  return {
    type,
    items: items.slice(0, cap),
    total: items.length,
    truncated: items.length > cap,
  }
}

export function groupResults(
  results: SearchResultItem[],
  cap: number = GROUP_CAP,
  searchTypes: FeatureSearchType[] = featureSearchTypes()
): SearchGroup[] {
  const buckets = new Map<string, SearchResultItem[]>()
  for (const item of results) {
    const bucket = buckets.get(item.type) ?? []
    bucket.push(item)
    buckets.set(item.type, bucket)
  }

  return searchTypeOrder(searchTypes)
    .filter((type) => (buckets.get(type)?.length ?? 0) > 0)
    .map((type) => capGroup(type, buckets.get(type) ?? [], cap))
}
