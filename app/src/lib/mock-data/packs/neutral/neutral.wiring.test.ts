import { describe, expect, it } from 'vitest'
import { mockDashboards, mockQueries, mockQueryResults } from './index'
import { CORE_VISUALIZATIONS } from '@veodyn/viz'

describe('neutral demo pack, cross-fixture wiring', () => {
  it('wires every gallery widget to a query and a result that exist', () => {
    const gallery = mockDashboards.find((d) => d.id === 5)
    const galleryTypes = new Set((gallery?.widgets ?? []).map((w) => w.visualization?.type))
    expect(gallery?.widgets.length).toBe(galleryTypes.size)
    expect(galleryTypes.size).toBeGreaterThan(0)

    for (const widget of gallery?.widgets ?? []) {
      const query = mockQueries.find((q) => q.id === widget.visualization?.query.id)
      const resultId = query?.latest_query_data_id
      const hasResult = resultId != null && mockQueryResults[resultId] != null
      expect(`${widget.id}: ${query ? 'query ok' : 'query MISSING'}`).toBe(`${widget.id}: query ok`)
      expect(`${widget.id}: ${hasResult ? 'result ok' : 'result MISSING'}`).toBe(`${widget.id}: result ok`)
    }
  })

  it('gives every registered visualization type a fixture', () => {
    const registered = CORE_VISUALIZATIONS.map((plugin) => plugin.type)
    expect(registered.length).toBeGreaterThan(10)

    const withFixtures = new Set([
      ...mockQueries.flatMap((q) => q.visualizations.map((v) => v.type)),
      ...mockDashboards.flatMap((d) => d.widgets.map((w) => w.visualization?.type)),
    ])

    for (const type of registered) {
      expect(`${type}: ${withFixtures.has(type) ? 'has a fixture' : 'NO FIXTURE'}`).toBe(
        `${type}: has a fixture`,
      )
    }
  })

})
