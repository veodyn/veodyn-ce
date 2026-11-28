import { USE_REAL_API } from '@/services/redash/config'
import * as queriesService from '@/services/redash/queries'
import * as dashboardsService from '@/services/redash/dashboards'
import * as catalogService from '@/services/catalog/client'
import { useMockDataStore } from '@/stores/mock-data-store'
import type { MockQuery, MockDashboard } from '@/lib/mock-data'
import type { Dataset } from '@/types/catalog'
import type { SearchResultItem, SearchSource } from './types'

export function hasTag(tags: string[] | undefined, tag: string): boolean {
  return (tags ?? []).includes(tag)
}

export function nothingAsked(query: string, tag: string | undefined): boolean {
  return !query.trim() && !tag
}

export function queryToResult(q: MockQuery): SearchResultItem {
  return {
    id: `query-${q.id}`,
    type: 'query',
    title: q.name,
    subtitle: q.description || undefined,
    href: `/queries/${q.id}`,
    updatedAt: q.updated_at,
  }
}

export function dashboardToResult(d: MockDashboard): SearchResultItem {
  return {
    id: `dashboard-${d.id}`,
    type: 'dashboard',
    title: d.name,
    href: `/dashboards/${d.id}`,
    updatedAt: d.updated_at,
  }
}

const queriesSource: SearchSource = {
  type: 'query',
  label: 'Queries',
  async search(query, { signal, tag }) {
    if (nothingAsked(query, tag)) return []
    if (USE_REAL_API) {
      const page = await queriesService.search(query, {
        signal,
        tags: tag ? [tag] : undefined,
      })
      return page.results.map(queryToResult)
    }
    const needle = query.toLowerCase()
    return useMockDataStore
      .getState()
      .queries.filter(
        (q) =>
          !q.is_archived &&
          (!tag || hasTag(q.tags, tag)) &&
          (!needle ||
            q.name.toLowerCase().includes(needle) ||
            q.description.toLowerCase().includes(needle))
      )
      .map(queryToResult)
  },
}

const dashboardsSource: SearchSource = {
  type: 'dashboard',
  label: 'Dashboards',
  async search(query, { signal, tag }) {
    if (nothingAsked(query, tag)) return []
    if (USE_REAL_API) {
      const page = await dashboardsService.search(query, {
        signal,
        tags: tag ? [tag] : undefined,
      })
      return page.results.map(dashboardToResult)
    }
    const needle = query.toLowerCase()
    return useMockDataStore
      .getState()
      .dashboards.filter(
        (d) =>
          !d.is_archived &&
          (!tag || hasTag(d.tags, tag)) &&
          (!needle || d.name.toLowerCase().includes(needle))
      )
      .map(dashboardToResult)
  },
}

export function datasetToResult(d: Dataset): SearchResultItem {
  return {
    id: `catalog-${d.id}`,
    type: 'catalog',
    title: d.name,
    subtitle: d.description || undefined,
    href: `/data/dataset/${d.id}`,
    updatedAt: d.freshness.lastUpdatedAt,
  }
}

const catalogSource: SearchSource = {
  type: 'catalog',
  label: 'Datasets',
  async search(query, { signal, tag }) {
    if (nothingAsked(query, tag)) return []
    if (USE_REAL_API) {
      const datasets = await catalogService.fetchCatalog({
        q: tag ? undefined : query,
        signal,
      })
      const tagged = tag ? datasets.filter((d) => hasTag(d.tags, tag)) : datasets
      const needle = query.trim().toLowerCase()
      return tagged
        .filter(
          (d) =>
            !needle ||
            d.name.toLowerCase().includes(needle) ||
            d.description.toLowerCase().includes(needle)
        )
        .map(datasetToResult)
    }
    const needle = query.toLowerCase()
    return useMockDataStore
      .getState()
      .datasets.filter(
        (d) =>
          (!tag || hasTag(d.tags, tag)) &&
          (!needle ||
            d.name.toLowerCase().includes(needle) ||
            d.description.toLowerCase().includes(needle))
      )
      .map(datasetToResult)
  },
}

export const SEARCH_SOURCES: SearchSource[] = [queriesSource, dashboardsSource, catalogSource]
