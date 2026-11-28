import { featureSearchTypes, type FeatureSearchType } from '@/features'

export const CORE_SEARCH_SOURCE_TYPES = ['query', 'dashboard', 'catalog'] as const

export type CoreSearchSourceType = (typeof CORE_SEARCH_SOURCE_TYPES)[number]

export type SearchSourceType = string

function isCoreSearchSourceType(type: string): type is CoreSearchSourceType {
  return (CORE_SEARCH_SOURCE_TYPES as readonly string[]).includes(type)
}

export interface SearchResultItem {
  id: string
  type: SearchSourceType
  title: string
  subtitle?: string
  href: string
  updatedAt?: string
}

export interface SearchSourceContext {
  signal?: AbortSignal
  tag?: string
}

export interface SearchSource {
  type: SearchSourceType
  label: string
  search: (query: string, ctx: SearchSourceContext) => Promise<SearchResultItem[]>
}

export const CORE_SEARCH_TYPE_LABELS: Record<CoreSearchSourceType, string> = {
  query: 'Queries',
  dashboard: 'Dashboards',
  catalog: 'Datasets',
}

export const CORE_SEARCH_TYPE_NOUNS: Record<CoreSearchSourceType, string> = {
  query: 'queries',
  dashboard: 'dashboards',
  catalog: 'datasets',
}

export function searchTypeLabel(
  type: string,
  searchTypes: FeatureSearchType[] = featureSearchTypes()
): string | undefined {
  if (isCoreSearchSourceType(type)) return CORE_SEARCH_TYPE_LABELS[type]
  return searchTypes.find((searchType) => searchType.type === type)?.label
}

export function searchTypeNoun(
  type: string,
  searchTypes: FeatureSearchType[] = featureSearchTypes()
): string | undefined {
  if (isCoreSearchSourceType(type)) return CORE_SEARCH_TYPE_NOUNS[type]
  return searchTypes.find((searchType) => searchType.type === type)?.noun
}
