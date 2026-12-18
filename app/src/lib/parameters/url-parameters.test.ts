import { describe, expect, it } from 'vitest'
import type { MockQueryParameter } from '@/lib/mock-data'
import { parameterValuesFromSearch, withValues } from './url-parameters'

const carrier: MockQueryParameter = { name: 'carrier', title: 'Carrier', type: 'enum', value: 'All', enumOptions: 'All\nLADOT' }
const vehicle: MockQueryParameter = { name: 'vehicle', title: 'Vehicle', type: 'query', value: '', queryId: 7 }
const match: MockQueryParameter = {
  name: 'match',
  title: 'Match',
  type: 'enum',
  value: ['MCA only', 'Direct only'],
  enumOptions: 'MCA only\nDirect only\nMatched by ID',
  multiValuesOptions: { prefix: "'", suffix: "'", separator: ',' },
}

describe('parameterValuesFromSearch', () => {
  it('takes a p_ value for each dashboard parameter the address names', () => {
    const search = new URLSearchParams('p_carrier=Long%20Beach%20Transit&p_vehicle=2523')
    expect(parameterValuesFromSearch(search, [carrier, vehicle])).toEqual({ carrier: 'Long Beach Transit', vehicle: '2523' })
  })

  it('ignores names the dashboard does not have and keys without the prefix', () => {
    const search = new URLSearchParams('p_route=41&carrier=LADOT&refresh=60')
    expect(parameterValuesFromSearch(search, [carrier])).toEqual({})
  })

  it('gives a multi-value parameter every repeated value as a list', () => {
    const search = new URLSearchParams('p_match=MCA%20only&p_match=Matched%20by%20ID')
    expect(parameterValuesFromSearch(search, [match])).toEqual({ match: ['MCA only', 'Matched by ID'] })
  })

  it('reads a JSON list for a multi-value parameter', () => {
    const search = new URLSearchParams(`p_match=${encodeURIComponent('["Direct only"]')}`)
    expect(parameterValuesFromSearch(search, [match])).toEqual({ match: ['Direct only'] })
  })

  it('wraps a single value for a multi-value parameter in a list', () => {
    const search = new URLSearchParams('p_match=MCA%20only')
    expect(parameterValuesFromSearch(search, [match])).toEqual({ match: ['MCA only'] })
  })

  it('takes the first value when a single-value parameter is repeated', () => {
    const search = new URLSearchParams('p_carrier=LADOT&p_carrier=OCTA')
    expect(parameterValuesFromSearch(search, [carrier])).toEqual({ carrier: 'LADOT' })
  })
})

describe('withValues', () => {
  it('replaces the default of each parameter that has a value and leaves the rest', () => {
    expect(withValues([carrier, vehicle], { vehicle: '2523' })).toEqual([carrier, { ...vehicle, value: '2523' }])
  })
})
