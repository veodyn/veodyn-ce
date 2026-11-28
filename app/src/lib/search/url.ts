import { featureSearchTypes, type FeatureSearchType } from '@/features'
import { CORE_SEARCH_SOURCE_TYPES, type SearchSourceType } from '@/services/search/types'

export type SearchTab = SearchSourceType | 'all'

export function searchTabs(searchTypes: FeatureSearchType[] = featureSearchTypes()): SearchTab[] {
  return ['all', ...CORE_SEARCH_SOURCE_TYPES, ...searchTypes.map((searchType) => searchType.type)]
}

export const SEARCH_TABS: SearchTab[] = searchTabs()

export function searchHref(query: string, tab: SearchTab, tag?: string): string {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (tab !== 'all') params.set('type', tab)
  if (tag) params.set('tag', tag)
  const qs = params.toString()
  return qs ? `/search?${qs}` : '/search'
}

export function tagHref(tag: string): string {
  return searchHref('', 'all', tag)
}

export function firstTag(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')
  return value.trim()
}

export function normalizeTab(raw: string | string[] | undefined): SearchTab {
  const value = Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')
  return (SEARCH_TABS as readonly string[]).includes(value) ? value : 'all'
}
