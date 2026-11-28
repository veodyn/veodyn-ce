import { describe, expect, it } from 'vitest'
import { Boxes } from 'lucide-react'
import type { FeatureSearchType } from '@/features'
import { firstTag, normalizeTab, searchHref, searchTabs, tagHref } from './url'

const WIDGET: FeatureSearchType = {
  type: 'widget',
  label: 'Widgets',
  noun: 'widgets',
  icon: Boxes,
}

describe('searchTabs', () => {
  it('puts All first and then every core source type in order', () => {
    expect(searchTabs([])).toEqual(['all', 'query', 'dashboard', 'catalog'])
  })

  it('appends contributed types after the core ones, in the order given', () => {
    expect(searchTabs([WIDGET, { ...WIDGET, type: 'gauge' }])).toEqual([
      'all',
      'query',
      'dashboard',
      'catalog',
      'widget',
      'gauge',
    ])
  })
})

describe('searchHref', () => {
  it('returns the bare page for an empty query on the All tab', () => {
    expect(searchHref('', 'all')).toBe('/search')
  })

  it('encodes the query', () => {
    expect(searchHref('on-time performance', 'all')).toBe('/search?q=on-time+performance')
  })

  it('includes the type for a non-All tab', () => {
    expect(searchHref('rwa', 'query')).toBe('/search?q=rwa&type=query')
  })

  it('keeps the type when the query is empty', () => {
    expect(searchHref('', 'catalog')).toBe('/search?type=catalog')
  })
})

describe('normalizeTab', () => {
  it('accepts a known source type', () => {
    expect(normalizeTab('dashboard')).toBe('dashboard')
  })

  it('falls back to all for an unknown type', () => {
    expect(normalizeTab('bogus')).toBe('all')
  })

  it('falls back to all when absent', () => {
    expect(normalizeTab(undefined)).toBe('all')
  })

  it('takes the first value of a repeated param', () => {
    expect(normalizeTab(['dashboard', 'query'])).toBe('dashboard')
    expect(normalizeTab(['bogus', 'dashboard'])).toBe('all')
  })
})

describe('tag facet in the URL', () => {
  it('builds a tag href with no search term', () => {
    expect(tagHref('rail-history')).toBe('/search?tag=rail-history')
  })

  it('encodes a tag that needs it', () => {
    expect(tagHref('a b&c')).toBe('/search?tag=a+b%26c')
  })

  it('keeps the term and tab alongside the tag', () => {
    expect(searchHref('bus', 'query', 'rail')).toBe('/search?q=bus&type=query&tag=rail')
  })

  it('omits the tag when there is none', () => {
    expect(searchHref('bus', 'all')).toBe('/search?q=bus')
  })

  it('takes the first of a repeated tag, and trims', () => {
    expect(firstTag(['a', 'b'])).toBe('a')
    expect(firstTag('  spaced  ')).toBe('spaced')
    expect(firstTag(undefined)).toBe('')
  })
})

describe('tag survives navigation', () => {
  it('keeps the tag when only the type changes', () => {
    expect(searchHref('', 'query', 'rail')).toBe('/search?type=query&tag=rail')
  })
})
