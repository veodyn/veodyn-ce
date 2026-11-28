import { describe, expect, it } from 'vitest'
import { Boxes } from 'lucide-react'
import type { FeatureSearchType } from '@/features'
import {
  CORE_SEARCH_SOURCE_TYPES,
  CORE_SEARCH_TYPE_LABELS,
  searchTypeLabel,
  searchTypeNoun,
} from '@/services/search/types'

const WIDGET: FeatureSearchType = {
  type: 'widget',
  label: 'Widgets',
  noun: 'widgets',
  icon: Boxes,
}

describe('search types', () => {
  it('enumerates the three core CE source types in IA order', () => {
    expect(CORE_SEARCH_SOURCE_TYPES).toEqual(['query', 'dashboard', 'catalog'])
  })

  it('labels every core source type for grouped display', () => {
    expect(Object.keys(CORE_SEARCH_TYPE_LABELS).sort()).toEqual(
      [...CORE_SEARCH_SOURCE_TYPES].sort()
    )
    expect(CORE_SEARCH_TYPE_LABELS.query).toBe('Queries')
    expect(CORE_SEARCH_TYPE_LABELS.dashboard).toBe('Dashboards')
    expect(CORE_SEARCH_TYPE_LABELS.catalog).toBe('Datasets')
  })

  it('resolves a contributed type from the registry it is given, and nothing from an empty one', () => {
    expect(searchTypeLabel('widget', [WIDGET])).toBe('Widgets')
    expect(searchTypeNoun('widget', [WIDGET])).toBe('widgets')
    expect(searchTypeLabel('widget', [])).toBeUndefined()
    expect(searchTypeNoun('widget', [])).toBeUndefined()
  })

  it('answers for a core type whatever the registry holds', () => {
    expect(searchTypeLabel('query', [])).toBe('Queries')
    expect(searchTypeNoun('query', [{ ...WIDGET, type: 'query', label: 'Nope', noun: 'nope' }])).toBe(
      'queries'
    )
  })

  it('returns undefined for a type nothing in this build claims', () => {
    expect(searchTypeLabel('bogus')).toBeUndefined()
    expect(searchTypeNoun('bogus')).toBeUndefined()
  })
})
