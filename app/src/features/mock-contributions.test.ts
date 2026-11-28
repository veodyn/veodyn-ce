import { describe, expect, it, vi } from 'vitest'
import { ErrorIds } from '@/lib/errorIds'
import { hydrateMockData, reapplyMockData } from '@/stores/mock-data-hydration'
import { assembleMockData } from './mock-contributions'
import type { FeatureDescriptor, MockDataFactory } from './types'

function featureWith(id: string, mockData: MockDataFactory): FeatureDescriptor {
  return { id, nav: [], routes: [], mockData }
}

function storeStub(initial: Record<string, unknown[]> = { kpis: [], reports: [], queries: [] }) {
  let state: Record<string, unknown> = { ...initial }
  return {
    getState: () => state,
    getInitialState: () => initial,
    setState: (patch: Partial<Record<string, unknown>>) => {
      state = { ...state, ...patch }
    },
    read: () => state,
  }
}

describe('assembleMockData', () => {
  it('is an empty record with no contributors, and does not throw', async () => {
    await expect(assembleMockData({})).resolves.toEqual({})
  })

  it('merges what each feature seeds, keyed by collection', async () => {
    const registry = {
      kpis: featureWith('kpis', async () => ({ kpis: [{ id: 'otp' }] })),
      reports: featureWith('reports', async () => ({ reports: [{ id: 'q3' }], publications: [] })),
    }

    await expect(assembleMockData(registry)).resolves.toEqual({
      kpis: [{ id: 'otp' }],
      reports: [{ id: 'q3' }],
      publications: [],
    })
  })

  it('concatenates two features that seed the same collection, in featureList order', async () => {
    const registry = {
      alerts: featureWith('alerts', async () => ({ feeds: ['from alerts'] })),
      kpis: featureWith('kpis', async () => ({ feeds: ['from kpis'] })),
    }

    await expect(assembleMockData(registry)).resolves.toEqual({
      feeds: ['from alerts', 'from kpis'],
    })
  })

  it('drops one feature s fixtures when its loader rejects, and keeps the rest', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const registry = {
      kpis: featureWith('kpis', async () => {
        throw new Error('chunk 404')
      }),
      reports: featureWith('reports', async () => ({ reports: [{ id: 'q3' }] })),
    }

    await expect(assembleMockData(registry)).resolves.toEqual({ reports: [{ id: 'q3' }] })
    expect(logged.mock.calls.flat().join(' ')).toContain(ErrorIds.MOCK_DATA_UNAVAILABLE)
    logged.mockRestore()
  })
})

describe('hydrateMockData', () => {
  it('leaves a collection nobody contributes as the empty array it already was', async () => {
    const store = storeStub()

    await hydrateMockData(store, {})

    expect(store.read().kpis).toEqual([])
    expect(store.read().reports).toEqual([])
    expect(store.read()).toHaveProperty('kpis')
  })

  it('fills the collections a feature contributes', async () => {
    const store = storeStub()

    await hydrateMockData(store, {
      kpis: featureWith('kpis', async () => ({ kpis: [{ id: 'otp' }] })),
    })

    expect(store.read().kpis).toEqual([{ id: 'otp' }])
    expect(store.read().reports).toEqual([])
  })

  it('adds to a collection the store seeds for itself, rather than emptying it', async () => {
    const store = storeStub({ publishedFeeds: [{ slug: 'vehicles-live' }] })

    await hydrateMockData(store, {
      messages: featureWith('messages', async () => ({
        publishedFeeds: [{ slug: 'downtown' }],
      })),
    })

    expect(store.read().publishedFeeds).toEqual([{ slug: 'vehicles-live' }, { slug: 'downtown' }])
  })

  it('puts the contributed rows back after a test helper resets the collection', async () => {
    const store = storeStub({ publishedFeeds: [{ slug: 'vehicles-live' }] })
    await hydrateMockData(store, {
      messages: featureWith('messages', async () => ({
        publishedFeeds: [{ slug: 'downtown' }],
      })),
    })

    store.setState({ publishedFeeds: [{ slug: 'vehicles-live' }] })
    reapplyMockData(store)

    expect(store.read().publishedFeeds).toEqual([{ slug: 'vehicles-live' }, { slug: 'downtown' }])
  })

  it('holds the same rows when it runs twice, as StrictMode makes it', async () => {
    const store = storeStub({ publishedFeeds: [{ slug: 'vehicles-live' }] })
    const registry = {
      messages: featureWith('messages', async () => ({
        publishedFeeds: [{ slug: 'downtown' }],
      })),
    }

    await hydrateMockData(store, registry)
    await hydrateMockData(store, registry)

    expect(store.read().publishedFeeds).toEqual([{ slug: 'vehicles-live' }, { slug: 'downtown' }])
  })

  it('ignores a contribution naming a collection the store does not declare', async () => {
    const store = storeStub()

    await hydrateMockData(store, {
      kpis: featureWith('kpis', async () => ({ kpiz: [{ id: 'typo' }] })),
    })

    expect(store.read()).not.toHaveProperty('kpiz')
  })
})
