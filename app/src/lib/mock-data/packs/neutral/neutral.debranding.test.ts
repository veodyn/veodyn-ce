import { describe, expect, it } from 'vitest'
import {
  currentUser,
  mockAlerts,
  mockAnnotations,
  mockDashboards,
  mockDataSources,
  mockDataSourceTypes,
  mockDatasets,
  mockDestinations,
  mockDestinationTypes,
  mockDomainHubs,
  mockCaptures,
  mockGroups,
  mockQueries,
  mockQueryResults,
  mockQuerySnippets,
  mockSchema,
  mockUsers,
} from './index'

const ALL_FIXTURES = {
  mockUsers,
  currentUser,
  mockQueries,
  mockQueryResults,
  mockDashboards,
  mockDataSources,
  mockDataSourceTypes,
  mockAlerts,
  mockGroups,
  mockDestinations,
  mockDestinationTypes,
  mockQuerySnippets,
  mockSchema,
  mockDatasets,
  mockDomainHubs,
  mockAnnotations,
  mockCaptures,
}

describe('neutral demo pack, publication guard', () => {
  it('is de-branded: no RIITS/LA references anywhere in the pack', () => {
    const everything = JSON.stringify(ALL_FIXTURES).toLowerCase()

    expect(everything).not.toContain('riits')
  })

  it('names none of our own or our customers real domains', () => {
    const everything = JSON.stringify(ALL_FIXTURES).toLowerCase()

    for (const domain of ['gurunetwork.ai', 'onriits.net', 'riits.internal']) {
      expect(everything, `neutral pack must not name ${domain}`).not.toContain(domain)
    }
  })
})
