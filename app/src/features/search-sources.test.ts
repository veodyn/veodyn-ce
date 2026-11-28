import { describe, expect, it, vi } from 'vitest'
import { assembleSearchSources } from './search-sources'
import { featureSearchTypes } from './index'
import type { FeatureDescriptor } from './types'
import { SEARCH_SOURCES } from '@/services/search/sources'
import { CORE_SEARCH_SOURCE_TYPES, type SearchSource } from '@/services/search/types'

function stubSource(type: string): SearchSource {
  return { type, label: type, search: async () => [] }
}

function stubFeature(id: string, source?: SearchSource): FeatureDescriptor {
  return {
    id,
    nav: [],
    routes: [],
    ...(source ? { searchSource: async () => source } : {}),
  }
}

describe('assembleSearchSources', () => {
  it('returns exactly the community sources when no feature contributes one', async () => {
    expect(await assembleSearchSources({})).toEqual(SEARCH_SOURCES)
    expect(SEARCH_SOURCES.map((source) => source.type)).toEqual([...CORE_SEARCH_SOURCE_TYPES])
  })

  it('hands back a copy, so a caller cannot mutate the community list', async () => {
    const assembled = await assembleSearchSources({})
    expect(assembled).not.toBe(SEARCH_SOURCES)
  })

  it('appends a contributed source after the community ones', async () => {
    const kpiish = stubSource('stub-kpi')
    const assembled = await assembleSearchSources({ kpis: stubFeature('kpis', kpiish) })
    expect(assembled).toEqual([...SEARCH_SOURCES, kpiish])
  })

  it('orders contributions by registry key, not by object insertion order', async () => {
    const zebra = stubSource('stub-zebra')
    const alpha = stubSource('stub-alpha')
    const assembled = await assembleSearchSources({
      zebra: stubFeature('zebra', zebra),
      alpha: stubFeature('alpha', alpha),
    })
    expect(assembled.map((source) => source.type)).toEqual([
      ...SEARCH_SOURCES.map((source) => source.type),
      'stub-alpha',
      'stub-zebra',
    ])
  })

  it('ignores a feature that contributes no search source', async () => {
    const contributed = stubSource('stub-kpi')
    const assembled = await assembleSearchSources({
      alerts: stubFeature('alerts'),
      kpis: stubFeature('kpis', contributed),
    })
    expect(assembled).toEqual([...SEARCH_SOURCES, contributed])
  })

  it('drops a source whose loader rejects, logs why, and keeps the rest', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const survivor = stubSource('stub-report')
    const assembled = await assembleSearchSources({
      kpis: { id: 'kpis', nav: [], routes: [], searchSource: () => Promise.reject(new Error('no chunk')) },
      reports: stubFeature('reports', survivor),
    })
    expect(assembled).toEqual([...SEARCH_SOURCES, survivor])
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('E_SEARCH_002'))
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('kpis'))
    logged.mockRestore()
  })

  it('loads each contributor once for a given registry, because search runs per keystroke', async () => {
    const factory = vi.fn(async () => stubSource('stub-kpi'))
    const registry = { kpis: { id: 'kpis', nav: [], routes: [], searchSource: factory } }
    await assembleSearchSources(registry)
    await assembleSearchSources(registry)
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('caches per registry, so one registry cannot answer for another', async () => {
    const first = stubSource('stub-first')
    const second = stubSource('stub-second')
    expect(await assembleSearchSources({ a: stubFeature('a', first) })).toEqual([...SEARCH_SOURCES, first])
    expect(await assembleSearchSources({ a: stubFeature('a', second) })).toEqual([...SEARCH_SOURCES, second])
  })

  it('retries a loader that failed instead of caching its absence for the session', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const late = stubSource('stub-late')
    const factory = vi
      .fn<() => Promise<SearchSource>>()
      .mockRejectedValueOnce(new Error('no chunk'))
      .mockResolvedValueOnce(late)
    const registry = { kpis: { id: 'kpis', nav: [], routes: [], searchSource: factory } }
    expect(await assembleSearchSources(registry)).toEqual(SEARCH_SOURCES)
    expect(await assembleSearchSources(registry)).toEqual([...SEARCH_SOURCES, late])
    expect(factory).toHaveBeenCalledTimes(2)
    logged.mockRestore()
  })

  it('defaults to the installed registry and still yields every community source', async () => {
    const assembled = await assembleSearchSources()
    expect(assembled.map((source) => source.type)).toEqual(
      expect.arrayContaining(SEARCH_SOURCES.map((source) => source.type))
    )
  })

  it('supplies a source for every search type the installed registry declares, and no others', async () => {
    const expected = new Set<string>([
      ...CORE_SEARCH_SOURCE_TYPES,
      ...featureSearchTypes().map((searchType) => searchType.type),
    ])
    const assembled = await assembleSearchSources()
    expect(new Set(assembled.map((source) => source.type))).toEqual(expected)
  })

  it('appends nothing when no installed feature contributes a source', async () => {
    expect((await assembleSearchSources({})).map((source) => source.type)).toEqual([
      ...CORE_SEARCH_SOURCE_TYPES,
    ])
    const quiet = await assembleSearchSources({
      alerts: stubFeature('alerts'),
      wall: stubFeature('wall'),
    })
    expect(quiet.map((source) => source.type)).toEqual([...CORE_SEARCH_SOURCE_TYPES])
  })
})
