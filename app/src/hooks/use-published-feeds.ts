'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { USE_REAL_API } from '@/services/redash/config'
import { withFixtureFallback } from '@/lib/backend-fallback'
import { widenedCapabilities } from '@/features/mock-capabilities'
import { useMockDataStore } from '@/stores/mock-data-store'
import * as queriesService from '@/services/redash/queries'
import { getResult } from '@/services/redash/execution'
import {
  createPublishedFeed,
  deletePublishedFeed,
  fetchAttempts,
  fetchFeedCapabilities,
  fetchPublishedFeed,
  fetchPublishedFeeds,
  publishNow,
  updatePublishedFeed,
} from '@/services/published-feeds/client'
import type { FeedCapabilities, PublishAttempt, PublishedFeed, PublishedFeedInput } from '@/types/published-feed'

const LIST_KEY = ['published-feeds']
const CAPABILITIES_KEY = ['published-feeds', 'capabilities']
const feedKey = (slug: string) => ['published-feeds', slug]
const attemptsKey = (slug: string) => ['published-feeds', slug, 'attempts']

const QUERY_BACKED_GBFS = {
  query: true,
  staticReference: false,
  columnMap: true,
  retirementOnFailure: false,
}
const QUERY_BACKED_GTFS_RT = {
  query: true,
  staticReference: true,
  columnMap: true,
  retirementOnFailure: false,
}

const COMMUNITY_CAPABILITIES: FeedCapabilities = {
  standards: [
    {
      standard: 'gbfs',
      versions: ['2.3', '3.0'],
      entities: ['stations', 'vehicles'],
      entityNeeds: { stations: QUERY_BACKED_GBFS, vehicles: QUERY_BACKED_GBFS },
      timezones: ['America/Los_Angeles', 'America/New_York', 'Europe/Berlin', 'Europe/London', 'UTC'],
    },
    {
      standard: 'gtfs-rt',
      versions: ['2.0'],
      entities: ['vehicle_positions'],
      entityNeeds: { vehicle_positions: QUERY_BACKED_GTFS_RT },
      timezones: [],
    },
  ],
}

export interface QueryResultColumns {
  resultId: number | null
  columns: string[]
}

function keyThatFollowsTheStore(key: readonly unknown[], feeds: PublishedFeed[]): unknown[] {
  return USE_REAL_API ? [...key] : [...key, feeds]
}

export function usePublishedFeeds() {
  const feeds = useMockDataStore((s) => s.publishedFeeds)
  return useQuery({
    queryKey: keyThatFollowsTheStore(LIST_KEY, feeds),
    queryFn: async ({ signal }) =>
      USE_REAL_API ? withFixtureFallback(() => fetchPublishedFeeds({ signal }), () => feeds) : feeds,
  })
}

export function usePublishedFeed(slug: string | undefined) {
  const feeds = useMockDataStore((s) => s.publishedFeeds)
  return useQuery({
    queryKey: keyThatFollowsTheStore(feedKey(slug ?? ''), feeds),
    enabled: slug != null,
    queryFn: async ({ signal }): Promise<PublishedFeed | null> => {
      const fixture = () => feeds.find((f) => f.slug === slug) ?? null
      if (!USE_REAL_API) return fixture()
      return withFixtureFallback(() => fetchPublishedFeed(slug as string, { signal }), fixture)
    },
  })
}

export function useFeedCapabilities() {
  return useQuery({
    queryKey: CAPABILITIES_KEY,
    queryFn: async ({ signal }): Promise<FeedCapabilities> => {
      const fixture = () => widenedCapabilities(COMMUNITY_CAPABILITIES)
      return USE_REAL_API
        ? withFixtureFallback(() => fetchFeedCapabilities({ signal }), fixture)
        : fixture()
    },
  })
}

export function useAttempts(slug: string | undefined) {
  const attempts = useMockDataStore((s) => s.publishAttempts)
  return useQuery({
    queryKey: attemptsKey(slug ?? ''),
    enabled: slug != null,
    queryFn: async ({ signal }): Promise<PublishAttempt[]> => {
      const fixture = () => attempts[slug as string] ?? []
      if (!USE_REAL_API) return fixture()
      return withFixtureFallback(() => fetchAttempts(slug as string, { signal }), fixture)
    },
  })
}

export function useCreatePublishedFeed() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (input: PublishedFeedInput) =>
      USE_REAL_API ? createPublishedFeed(input) : store.createPublishedFeed(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: LIST_KEY }),
  })
}

export function useUpdatePublishedFeed() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (vars: { slug: string; input: PublishedFeedInput }) =>
      USE_REAL_API
        ? updatePublishedFeed(vars.slug, vars.input)
        : store.updatePublishedFeed(vars.slug, vars.input),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: LIST_KEY })
      qc.invalidateQueries({ queryKey: feedKey(vars.slug) })
      qc.invalidateQueries({ queryKey: attemptsKey(vars.slug) })
    },
  })
}

export function useDeletePublishedFeed() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (slug: string) =>
      USE_REAL_API ? deletePublishedFeed(slug) : store.deletePublishedFeed(slug),
    onSuccess: () => qc.invalidateQueries({ queryKey: LIST_KEY }),
  })
}

export function useQueryResultColumns(queryId: number | null | undefined) {
  const queries = useMockDataStore((s) => s.queries)
  const queryResults = useMockDataStore((s) => s.queryResults)
  return useQuery({
    queryKey: ['published-feeds', 'query-result-columns', queryId],
    enabled: queryId != null,
    queryFn: async (): Promise<QueryResultColumns> => {
      if (!USE_REAL_API) {
        const query = queries.find((q) => q.id === queryId)
        const resultId = query?.latest_query_data_id ?? null
        const columns = resultId != null ? (queryResults[resultId]?.data.columns.map((c) => c.name) ?? []) : []
        return { resultId, columns }
      }
      const query = await queriesService.get(queryId as number)
      const resultId = query?.latest_query_data_id ?? null
      if (resultId == null) return { resultId: null, columns: [] }
      const result = await getResult(resultId)
      return { resultId, columns: result.data.columns.map((c) => c.name) }
    },
  })
}

export function usePublishNow() {
  const qc = useQueryClient()
  const store = useMockDataStore()
  return useMutation({
    mutationFn: async (slug: string) => (USE_REAL_API ? publishNow(slug) : store.recordPublishAttempt(slug)),
    onSuccess: (_data, slug) => qc.invalidateQueries({ queryKey: attemptsKey(slug) }),
  })
}
