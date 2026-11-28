import { Bell, Star } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { buildSidebarSections, type SidebarModelInput } from '@/lib/sidebar-nav'
import { NEUTRAL_CONFIG, toClientConfig, type ClientConfig } from '@/lib/config-schema'
import {
  FEATURES,
  enabledFeatures,
  featureList,
  featureNavRows,
  featureRouteFor,
  featureSearchTypes,
  hasFeature,
  installsNoFeaturePackages,
  type FeatureDescriptor,
} from './index'

const STUB: Record<string, FeatureDescriptor> = {
  beta: {
    id: 'beta',
    nav: [
      { label: 'Beta', href: '/beta', icon: Bell, section: 'monitor' },
      { label: 'Beta Admin', href: '/admin/beta', icon: Bell, section: 'admin' },
    ],
    routes: [{ pattern: /^\/beta\/[^/]+\/show\/?$/, bareChrome: true, forcedTheme: 'dark' }],
  },
  alpha: {
    id: 'alpha',
    nav: [{ label: 'Alpha', href: '/alpha', icon: Star, section: 'library' }],
    searchType: { type: 'alpha', label: 'Alpha', noun: 'alpha', icon: Star },
    routes: [{ pattern: /^\/alpha\/print\/?$/, forcedTheme: 'light' }],
  },
}

const CONFIG = toClientConfig(NEUTRAL_CONFIG)

function withMessages(enabled: boolean): ClientConfig {
  return { ...CONFIG, messages: { enabled } }
}

const SWITCHABLE: Record<string, FeatureDescriptor> = {
  ...STUB,
  gamma: {
    id: 'gamma',
    enabled: (config) => config.messages.enabled,
    nav: [{ label: 'Gamma', href: '/gamma', icon: Star, section: 'library' }],
    searchType: { type: 'gamma', label: 'Gamma', noun: 'gamma', icon: Star },
    routes: [],
  },
}

describe('enabledFeatures', () => {
  it('keeps a package with no switch of its own, whatever the config says', () => {
    expect(Object.keys(enabledFeatures(withMessages(false), STUB)).sort()).toEqual(['alpha', 'beta'])
  })

  it('drops the package its own switch turns off, and every contribution with it', () => {
    const off = enabledFeatures(withMessages(false), SWITCHABLE)

    expect(Object.keys(off).sort()).toEqual(['alpha', 'beta'])
    expect(featureNavRows('library', off).map((row) => row.label)).toEqual(['Alpha'])
    expect(featureSearchTypes(off).map((type) => type.type)).toEqual(['alpha'])
    expect(hasFeature('gamma', off)).toBe(false)
  })

  it('keeps it when the switch is on', () => {
    const on = enabledFeatures(withMessages(true), SWITCHABLE)

    expect(Object.keys(on).sort()).toEqual(['alpha', 'beta', 'gamma'])
    expect(featureNavRows('library', on).map((row) => row.label)).toEqual(['Alpha', 'Gamma'])
    expect(featureSearchTypes(on).map((type) => type.type)).toEqual(['alpha', 'gamma'])
  })

  it('returns the registry itself when nothing is switched off, and one stable object when something is', () => {
    expect(enabledFeatures(withMessages(true), SWITCHABLE)).toBe(SWITCHABLE)
    expect(enabledFeatures(withMessages(false), SWITCHABLE)).toBe(
      enabledFeatures(withMessages(false), SWITCHABLE)
    )
    expect(enabledFeatures({ ...withMessages(false) }, SWITCHABLE)).toBe(
      enabledFeatures(withMessages(false), SWITCHABLE)
    )
  })
})

describe('featureNavRows', () => {
  it('returns one section of rows, in featureList order', () => {
    expect(featureNavRows('library', STUB).map((row) => row.label)).toEqual(['Alpha'])
    expect(featureNavRows('monitor', STUB).map((row) => row.label)).toEqual(['Beta'])
    expect(featureNavRows('admin', STUB).map((row) => row.label)).toEqual(['Beta Admin'])
  })

  it('gives a row no section other than its own', () => {
    const everySection = [
      ...featureNavRows('library', STUB),
      ...featureNavRows('monitor', STUB),
      ...featureNavRows('admin', STUB),
    ]
    expect(everySection).toHaveLength(3)
  })

  it('gates an admin row behind canAccessAdmin, via the admin section it lives in', () => {
    const base: SidebarModelInput = {
      domains: [],
      canAccessAdmin: true,
      canViewInstanceAdmin: false,
      features: { query_snippets: false, query_drafts: false },
    }
    const featureNav = (section: Parameters<typeof featureNavRows>[0]) => featureNavRows(section, STUB)

    const adminSection = buildSidebarSections(base, featureNav).find((s) => s.id === 'admin')
    expect(adminSection?.items.some((i) => i.href === '/admin/beta')).toBe(true)

    const nonAdminSections = buildSidebarSections({ ...base, canAccessAdmin: false }, featureNav)
    expect(nonAdminSections.some((s) => s.id === 'admin')).toBe(false)
  })
})

describe('featureSearchTypes', () => {
  it('returns a type per descriptor that declares one, and skips the ones that do not', () => {
    expect(featureSearchTypes(STUB).map((searchType) => searchType.type)).toEqual(['alpha'])
  })
})

describe('featureRouteFor', () => {
  it('matches a route a descriptor claims, and carries its chrome and theme', () => {
    const route = featureRouteFor('/beta/7/show', STUB)
    expect(route).toBeDefined()
    expect(route?.forcedTheme).toBe('dark')
    expect(route?.bareChrome).toBe(true)
  })

  it('does not match a path the pattern excludes', () => {
    expect(featureRouteFor('/beta/7', STUB)).toBeUndefined()
  })

  it('finds a second descriptor s route, not only the first one it walks', () => {
    expect(featureRouteFor('/alpha/print', STUB)?.forcedTheme).toBe('light')
  })
})

describe('the registry itself', () => {
  it('gives every descriptor an id equal to its own key', () => {
    for (const [key, feature] of Object.entries(FEATURES)) {
      expect(feature.id).toBe(key)
    }
  })

  it('sorts featureList() by key', () => {
    expect(featureList(STUB).map((feature) => feature.id)).toEqual(['alpha', 'beta'])
  })

  it('answers hasFeature for a package it holds and for one it does not', () => {
    expect(hasFeature('alpha', STUB)).toBe(true)
    expect(hasFeature('forecast', STUB)).toBe(false)
    expect(hasFeature('toString', STUB)).toBe(false)
  })
})

describe('the registry helpers against an empty registry', () => {
  it('featureList returns nothing', () => {
    expect(featureList({})).toEqual([])
  })

  it('featureNavRows returns nothing for every section', () => {
    expect(featureNavRows('library', {})).toEqual([])
    expect(featureNavRows('monitor', {})).toEqual([])
    expect(featureNavRows('admin', {})).toEqual([])
  })

  it('featureSearchTypes returns nothing', () => {
    expect(featureSearchTypes({})).toEqual([])
  })

  it('featureRouteFor finds nothing, not even a route a descriptor really owns', () => {
    expect(featureRouteFor('/beta/7/show', {})).toBeUndefined()
    expect(featureRouteFor('/alpha/print', {})).toBeUndefined()
  })

  it('hasFeature answers false for every key, including one a fixture holds', () => {
    expect(hasFeature('alpha', {})).toBe(false)
    expect(hasFeature('beta', {})).toBe(false)
  })

  it('installsNoFeaturePackages answers for the registry it is given', () => {
    expect(installsNoFeaturePackages({})).toBe(true)
    expect(installsNoFeaturePackages(STUB)).toBe(false)
    expect(installsNoFeaturePackages({ alpha: STUB.alpha })).toBe(false)
  })
})
