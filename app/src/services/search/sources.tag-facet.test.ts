import { afterEach, describe, expect, it } from 'vitest'
import { SEARCH_SOURCES, hasTag } from '@/services/search/sources'
import { useMockDataStore } from '@/stores/mock-data-store'
import { makeDashboard, makeDataset, makeQuery } from '@/services/search/search-test-fixtures'
import type { SearchSource, SearchSourceType } from '@/services/search/types'

function sourceFor(type: SearchSourceType): SearchSource {
  const source = SEARCH_SOURCES.find((s) => s.type === type)
  if (!source) throw new Error(`no source for ${type}`)
  return source
}

afterEach(() => {
  useMockDataStore.setState({
    queries: [],
    dashboards: [],
    datasets: [],
  })
})

describe('tag facet', () => {
  it('matches a tag exactly, including case', () => {
    expect(hasTag(['rail'], 'rail')).toBe(true)
    expect(hasTag(['Rail'], 'rail')).toBe(false)
    expect(hasTag(['rail-history'], 'rail')).toBe(false)
    expect(hasTag([], 'rail')).toBe(false)
    expect(hasTag(undefined, 'rail')).toBe(false)
  })

  it('returns everything carrying the tag, with no search term', async () => {
    const tagged = makeQuery(1, 'Boardings', ['rail'])
    const untagged = makeQuery(2, 'Rail mentions in the name')
    useMockDataStore.setState({ queries: [tagged, untagged] })

    const results = await sourceFor('query').search('', { tag: 'rail' })

    expect(results.map((r) => r.title)).toEqual(['Boardings'])
  })

  it('narrows by the term as well when both are given', async () => {
    useMockDataStore.setState({
      queries: [makeQuery(1, 'Rail boardings', ['rail']), makeQuery(2, 'Rail delays', ['rail'])],
    })

    const results = await sourceFor('query').search('delays', { tag: 'rail' })

    expect(results.map((r) => r.title)).toEqual(['Rail delays'])
  })

  it('filters dashboards and datasets by tag too', async () => {
    useMockDataStore.setState({
      dashboards: [makeDashboard(1, 'Transit', ['rail']), makeDashboard(2, 'Weather', ['air'])],
      datasets: [makeDataset('a', 'Vehicles', ['rail']), makeDataset('b', 'Stations', ['bike'])],
    })

    expect((await sourceFor('dashboard').search('', { tag: 'rail' })).map((r) => r.title)).toEqual([
      'Transit',
    ])
    expect((await sourceFor('catalog').search('', { tag: 'rail' })).map((r) => r.title)).toEqual([
      'Vehicles',
    ])
  })

  it('still returns nothing when neither a term nor a tag is given', async () => {
    useMockDataStore.setState({ queries: [makeQuery(1, 'Anything', ['rail'])] })

    expect(await sourceFor('query').search('', {})).toEqual([])
  })
})
