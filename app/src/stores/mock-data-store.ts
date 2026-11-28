import { create } from 'zustand'
import {
  mockQueries, type MockQuery,
  mockDashboards, type MockDashboard,
  mockDataSources, type MockDataSource,
  mockAlerts, type MockAlert,
  mockUsers, type MockUser,
  mockGroups, type MockGroup,
  mockDestinations, type MockDestination,
  mockQuerySnippets, type MockQuerySnippet,
  mockQueryResults, type MockQueryResult,
  mockDatasets, mockDomainHubs,
  mockAnnotations,
} from '@/lib/mock-data'
import type { Dataset, DomainHub } from '@/types/catalog'
import type { Annotation } from '@veodyn/viz/types/annotation'
import { hydrateMockData } from './mock-data-hydration'
import { createCaptureSlice, type CaptureSlice } from './capture-slice'
import { createConnectorSlice, type ConnectorSlice } from './connector-slice'
import { createPublishedFeedSlice, type PublishedFeedSlice } from './published-feed-slice'
import { createContributedSlices, type ContributedSlices } from './generated-mock-slices'

interface MockDataCore {
  queries: MockQuery[]
  dashboards: MockDashboard[]
  dataSources: MockDataSource[]
  alerts: MockAlert[]
  users: MockUser[]
  groups: MockGroup[]
  destinations: MockDestination[]
  querySnippets: MockQuerySnippet[]
  queryResults: Record<number, MockQueryResult>
  favorites: { queries: number[]; dashboards: number[]; sidecar: Record<string, string[]> }
  accessGrants: { queries: Record<number, number[]>; dashboards: Record<number, number[]> }
  datasets: Dataset[]
  domainHubs: DomainHub[]
  annotations: Annotation[]

  addQuery: (query: MockQuery) => void
  updateQuery: (id: number, updates: Partial<MockQuery>) => void

  addDashboard: (dashboard: MockDashboard) => void
  updateDashboard: (id: number, updates: Partial<MockDashboard>) => void
  deleteDashboard: (id: number) => void

  addDataSource: (ds: MockDataSource) => void
  updateDataSource: (id: number, updates: Partial<MockDataSource>) => void
  deleteDataSource: (id: number) => void

  addAlert: (alert: MockAlert) => void
  updateAlert: (id: number, updates: Partial<MockAlert>) => void
  deleteAlert: (id: number) => void

  addUser: (user: MockUser) => void
  updateUser: (id: number, updates: Partial<MockUser>) => void

  addGroup: (group: MockGroup) => void
  deleteGroup: (id: number) => void

  addDestination: (dest: MockDestination) => void
  updateDestination: (id: number, updates: Partial<MockDestination>) => void
  deleteDestination: (id: number) => void

  addQuerySnippet: (snippet: MockQuerySnippet) => void
  updateQuerySnippet: (id: number, updates: Partial<MockQuerySnippet>) => void
  deleteQuerySnippet: (id: number) => void

  addAnnotation: (annotation: Annotation) => void
  deleteAnnotation: (id: number) => void

  toggleFavorite: (type: 'queries' | 'dashboards', id: number) => void
  toggleVeodynFavorite: (kind: string, id: string) => void
  grantAccess: (type: 'queries' | 'dashboards', id: number, userId: number) => void
  revokeAccess: (type: 'queries' | 'dashboards', id: number, userId: number) => void

  nextId: (collection: 'queries' | 'dashboards' | 'dataSources' | 'alerts' | 'users' | 'groups' | 'destinations' | 'querySnippets' | 'annotations') => number
}

export type MockDataState = MockDataCore &
  CaptureSlice &
  ConnectorSlice &
  PublishedFeedSlice &
  ContributedSlices

export const useMockDataStore = create<MockDataState>((set, get, store) => ({
  ...createContributedSlices(set, get, store),
  ...createCaptureSlice(set, get, store),
  ...createConnectorSlice(set, get, store),
  ...createPublishedFeedSlice(set, get, store),
  queries: [...mockQueries],
  dashboards: [...mockDashboards],
  dataSources: [...mockDataSources],
  alerts: [...mockAlerts],
  users: [...mockUsers],
  groups: [...mockGroups],
  destinations: [...mockDestinations],
  querySnippets: [...mockQuerySnippets],
  queryResults: { ...mockQueryResults },
  datasets: [...mockDatasets],
  domainHubs: [...mockDomainHubs],
  annotations: [...mockAnnotations],
  favorites: {
    queries: mockQueries.filter((q) => q.is_favorite).map((q) => q.id),
    dashboards: mockDashboards.filter((d) => d.is_favorite).map((d) => d.id),
    sidecar: {},
  },
  accessGrants: { queries: {}, dashboards: {} },

  addQuery: (query) => set((s) => ({ queries: [...s.queries, query] })),
  updateQuery: (id, updates) =>
    set((s) => ({
      queries: s.queries.map((q) => (q.id === id ? { ...q, ...updates } : q)),
    })),
  addDashboard: (dashboard) =>
    set((s) => ({ dashboards: [...s.dashboards, dashboard] })),
  updateDashboard: (id, updates) =>
    set((s) => ({
      dashboards: s.dashboards.map((d) =>
        d.id === id ? { ...d, ...updates } : d
      ),
    })),
  deleteDashboard: (id) =>
    set((s) => ({ dashboards: s.dashboards.filter((d) => d.id !== id) })),

  addDataSource: (ds) =>
    set((s) => ({ dataSources: [...s.dataSources, ds] })),
  updateDataSource: (id, updates) =>
    set((s) => ({
      dataSources: s.dataSources.map((ds) =>
        ds.id === id ? { ...ds, ...updates } : ds
      ),
    })),
  deleteDataSource: (id) =>
    set((s) => ({ dataSources: s.dataSources.filter((ds) => ds.id !== id) })),

  addAlert: (alert) => set((s) => ({ alerts: [...s.alerts, alert] })),
  updateAlert: (id, updates) =>
    set((s) => ({
      alerts: s.alerts.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    })),
  deleteAlert: (id) =>
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),

  addUser: (user) => set((s) => ({ users: [...s.users, user] })),
  updateUser: (id, updates) =>
    set((s) => ({
      users: s.users.map((u) => (u.id === id ? { ...u, ...updates } : u)),
    })),

  addGroup: (group) => set((s) => ({ groups: [...s.groups, group] })),
  deleteGroup: (id) =>
    set((s) => ({ groups: s.groups.filter((g) => g.id !== id) })),

  addDestination: (dest) =>
    set((s) => ({ destinations: [...s.destinations, dest] })),
  updateDestination: (id, updates) =>
    set((s) => ({
      destinations: s.destinations.map((d) =>
        d.id === id ? { ...d, ...updates } : d
      ),
    })),
  deleteDestination: (id) =>
    set((s) => ({ destinations: s.destinations.filter((d) => d.id !== id) })),

  addQuerySnippet: (snippet) =>
    set((s) => ({ querySnippets: [...s.querySnippets, snippet] })),
  updateQuerySnippet: (id, updates) =>
    set((s) => ({
      querySnippets: s.querySnippets.map((qs) =>
        qs.id === id ? { ...qs, ...updates } : qs
      ),
    })),
  deleteQuerySnippet: (id) =>
    set((s) => ({
      querySnippets: s.querySnippets.filter((qs) => qs.id !== id),
    })),

  addAnnotation: (annotation) =>
    set((s) => ({ annotations: [...s.annotations, annotation] })),
  deleteAnnotation: (id) =>
    set((s) => ({ annotations: s.annotations.filter((a) => a.id !== id) })),

  toggleFavorite: (type, id) =>
    set((s) => {
      const current = s.favorites[type]
      const next = current.includes(id)
        ? current.filter((fid) => fid !== id)
        : [...current, id]

      if (type === 'queries') {
        return {
          favorites: { ...s.favorites, [type]: next },
          queries: s.queries.map((q) =>
            q.id === id ? { ...q, is_favorite: next.includes(id) } : q
          ),
        }
      }
      return {
        favorites: { ...s.favorites, [type]: next },
        dashboards: s.dashboards.map((d) =>
          d.id === id ? { ...d, is_favorite: next.includes(id) } : d
        ),
      }
    }),

  toggleVeodynFavorite: (kind, id) =>
    set((s) => {
      const current = s.favorites.sidecar[kind] ?? []
      const next = current.includes(id) ? current.filter((fid) => fid !== id) : [...current, id]
      return { favorites: { ...s.favorites, sidecar: { ...s.favorites.sidecar, [kind]: next } } }
    }),

  grantAccess: (type, id, userId) =>
    set((s) => {
      const current = s.accessGrants[type][id] ?? []
      if (current.includes(userId)) return {}
      return {
        accessGrants: {
          ...s.accessGrants,
          [type]: { ...s.accessGrants[type], [id]: [...current, userId] },
        },
      }
    }),

  revokeAccess: (type, id, userId) =>
    set((s) => ({
      accessGrants: {
        ...s.accessGrants,
        [type]: {
          ...s.accessGrants[type],
          [id]: (s.accessGrants[type][id] ?? []).filter((uid) => uid !== userId),
        },
      },
    })),

  nextId: (collection) => {
    const items = get()[collection] as { id: number }[]
    return items.length > 0 ? Math.max(...items.map((i) => i.id)) + 1 : 1
  },
}))

export const mockDataReady = hydrateMockData(useMockDataStore)
