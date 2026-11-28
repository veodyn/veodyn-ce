import { describe, expect, it } from 'vitest'
import * as neutral from './neutral'
import * as empty from './empty'
import * as active from './active'

const VALUE_EXPORTS = [
  'mockUsers',
  'currentUser',
  'mockQueries',
  'mockQueryResults',
  'mockDashboards',
  'mockDataSources',
  'mockDataSourceTypes',
  'mockAlerts',
  'mockGroups',
  'mockDestinations',
  'mockDestinationTypes',
  'mockQuerySnippets',
  'mockSchema',
  'mockDatasets',
  'mockDomainHubs',
  'mockAnnotations',
  'mockCaptures',
  'mockPublishedFeeds',
  'mockPublishAttempts',
] as const

const PACKS = { neutral, empty, active }

function valueNames(pack: object): string[] {
  return Object.keys(pack)
    .filter((key) => typeof (pack as Record<string, unknown>)[key] !== 'undefined')
    .sort()
}

describe('every pack is substitutable for every other', () => {
  it.each(Object.keys(PACKS))('%s exports exactly the agreed value surface', (name) => {
    const pack = PACKS[name as keyof typeof PACKS]
    expect(valueNames(pack)).toEqual([...VALUE_EXPORTS].sort())
  })

  it.each(VALUE_EXPORTS)('%s is defined in all three packs', (name) => {
    for (const [packName, pack] of Object.entries(PACKS)) {
      expect((pack as Record<string, unknown>)[name], `${packName}.${name}`).toBeDefined()
    }
  })

  it.each(VALUE_EXPORTS)('%s has the same shape in empty as in neutral', (name) => {
    const neutralValue = (neutral as Record<string, unknown>)[name]
    const emptyValue = (empty as Record<string, unknown>)[name]
    expect(Array.isArray(emptyValue), `${name} array-ness`).toBe(Array.isArray(neutralValue))
    expect(typeof emptyValue, `${name} type`).toBe(typeof neutralValue)
  })
})

describe('the empty pack carries no fixture data', () => {
  it.each(VALUE_EXPORTS.filter((n) => n !== 'currentUser'))('%s is empty', (name) => {
    const value = (empty as Record<string, unknown>)[name]
    if (Array.isArray(value)) {
      expect(value).toHaveLength(0)
    } else {
      expect(Object.keys(value as object)).toHaveLength(0)
    }
  })

  it('has a currentUser that no credential can match and no lookup can find', () => {
    expect(empty.currentUser.email).toBe('')
    expect(empty.currentUser.is_disabled).toBe(true)
    expect(empty.mockUsers).toHaveLength(0)
  })
})
