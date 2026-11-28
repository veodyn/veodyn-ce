import { Star } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { buildSidebarSections, type SidebarModelInput } from '@/lib/sidebar-nav'
import type { FeatureNavRow, NavSectionId } from '@/features'

const OFF = { query_snippets: false, query_drafts: false }
const SIGNED_IN: SidebarModelInput = {
  domains: [],
  canAccessAdmin: false,
  canViewInstanceAdmin: false,
  features: OFF,
}

function build(
  overrides: Partial<SidebarModelInput> = {},
  featureNav?: (section: NavSectionId) => FeatureNavRow[]
) {
  return buildSidebarSections({ ...SIGNED_IN, ...overrides }, featureNav)
}

const NO_FEATURE_ROWS = (): FeatureNavRow[] => []

const STUB_ROWS: Record<NavSectionId, FeatureNavRow[]> = {
  library: [{ label: 'Alpha', href: '/alpha', icon: Star, section: 'library' }],
  monitor: [{ label: 'Beta', href: '/beta', icon: Star, section: 'monitor' }],
  admin: [{ label: 'Gamma', href: '/admin/gamma', icon: Star, section: 'admin' }],
}
const CONTRIBUTED_ROWS = (section: NavSectionId): FeatureNavRow[] => STUB_ROWS[section]

const ORG_ADMIN: Partial<SidebarModelInput> = { canAccessAdmin: true }
const SUPER_ADMIN: Partial<SidebarModelInput> = {
  canAccessAdmin: true,
  canViewInstanceAdmin: true,
}

describe('buildSidebarSections', () => {
  it('returns the fixed primary group plus section groups, no admin by default', () => {
    const sections = build()
    expect(sections.map((s) => s.id)).toEqual([
      'primary',
      'library',
      'monitor',
      'connect',
    ])
    const primary = sections.find((s) => s.id === 'primary')
    expect(primary?.items.map((i) => i.href)).toEqual([
      '/',
      '/search',
      '/data',
      '/discover',
      '/favorites',
    ])
  })

  it('lists Published Feeds in CONNECT beside APIs and MCP', () => {
    const connect = build().find((s) => s.id === 'connect')
    expect(connect?.items.map((i) => i.href)).toEqual([
      '/connect/apis',
      '/connect/mcp',
      '/connect/feeds',
    ])
  })

  it('includes the ADMIN section only when canAccessAdmin is true', () => {
    expect(build().some((s) => s.id === 'admin')).toBe(false)
    expect(build(ORG_ADMIN).at(-1)?.id).toBe('admin')
  })

  it('lists the full ADMIN item set for a super admin', () => {
    const adminSection = build(SUPER_ADMIN, CONTRIBUTED_ROWS).find((s) => s.id === 'admin')
    expect(adminSection?.items.map((i) => i.href)).toEqual([
      '/data-sources',
      '/destinations',
      '/users',
      '/admin/gamma',
      '/admin/plugins',
      '/settings',
      '/admin/status',
      '/admin/jobs',
      '/admin/outdated',
    ])
  })

  it('keeps the instance-wide rows out of an org admin nav', () => {
    const adminSection = build(ORG_ADMIN, CONTRIBUTED_ROWS).find((s) => s.id === 'admin')
    expect(adminSection?.items.map((i) => i.href)).toEqual([
      '/data-sources',
      '/destinations',
      '/users',
      '/admin/gamma',
      '/admin/plugins',
      '/settings',
    ])
  })

  it('offers the plugins page to an org admin', () => {
    const hrefs = build(ORG_ADMIN)
      .find((s) => s.id === 'admin')
      ?.items.map((i) => i.href)
    expect(hrefs).toContain('/admin/plugins')
  })

  it('labels every row with its destination h1', () => {
    const H1_BY_HREF: Record<string, string> = {
      '/search': 'Search',
      '/data': 'Data Catalog',
      '/discover': 'Discover',
      '/favorites': 'Favorites',
      '/queries': 'Queries',
      '/dashboards': 'Dashboards',
      '/query-snippets': 'Query Snippets',
      '/captures': 'Captures',
      '/schedules': 'Schedules',
      '/connect/apis': 'APIs',
      '/connect/mcp': 'MCP',
      '/connect/feeds': 'Published Feeds',
      '/data-sources': 'Data Sources',
      '/destinations': 'Alert Notifications',
      '/users': 'Team',
      '/admin/plugins': 'Plugins',
      '/settings': 'Settings',
      '/admin/status': 'System Status',
      '/admin/jobs': 'Query Jobs',
      '/admin/outdated': 'Outdated Queries',
    }
    const NO_FIXED_H1 = new Set(['/'])

    const rows = build(
      { ...SUPER_ADMIN, features: { query_snippets: true, query_drafts: true } },
      NO_FEATURE_ROWS
    ).flatMap((section) => section.items)

    const unmapped = rows
      .filter((row) => !NO_FIXED_H1.has(row.href))
      .filter((row) => !(row.href in H1_BY_HREF))
      .map((row) => row.href)
    expect(unmapped).toEqual([])

    const drifted = rows
      .filter((row) => row.href in H1_BY_HREF)
      .filter((row) => row.label !== H1_BY_HREF[row.href])
      .map((row) => `${row.href}: nav says "${row.label}"`)
    expect(drifted).toEqual([])
  })

  it('appends config domains as Data hub links', () => {
    const primary = build({ domains: [{ key: 'transit', label: 'Transit' }] }).find(
      (s) => s.id === 'primary'
    )
    expect(
      primary?.items.some((i) => i.href === '/data/transit' && i.label === 'Transit')
    ).toBe(true)
  })

  it('leaves Query Snippets out of LIBRARY unless the feature is on', () => {
    const library = build({}, CONTRIBUTED_ROWS).find((s) => s.id === 'library')
    expect(library?.items.some((i) => i.href === '/query-snippets')).toBe(false)
    expect(library?.items.map((i) => i.href)).toEqual(['/queries', '/dashboards', '/alpha'])
  })

  it('lists Query Snippets in LIBRARY when the feature is on', () => {
    const library = build(
      { features: { query_snippets: true, query_drafts: true } },
      CONTRIBUTED_ROWS
    ).find((s) => s.id === 'library')
    expect(library?.items.map((i) => i.href)).toEqual([
      '/queries',
      '/dashboards',
      '/alpha',
      '/query-snippets',
    ])
    expect(library?.items.at(-1)?.label).toBe('Query Snippets')
  })

  describe('with no feature nav rows (an empty registry)', () => {
    it('keeps LIBRARY present with just the CE rows, not empty', () => {
      const library = build({}, NO_FEATURE_ROWS).find((s) => s.id === 'library')
      expect(library?.items.map((i) => i.href)).toEqual(['/queries', '/dashboards'])
    })

    it('keeps MONITOR present with just the CE rows, not empty', () => {
      const monitor = build({}, NO_FEATURE_ROWS).find((s) => s.id === 'monitor')
      expect(monitor?.items.map((i) => i.href)).toEqual(['/captures', '/schedules'])
    })

    it('keeps ADMIN present with just the CE rows, not empty', () => {
      const admin = build(SUPER_ADMIN, NO_FEATURE_ROWS).find((s) => s.id === 'admin')
      expect(admin?.items.map((i) => i.href)).toEqual([
        '/data-sources',
        '/destinations',
        '/users',
        '/admin/plugins',
        '/settings',
        '/admin/status',
        '/admin/jobs',
        '/admin/outdated',
      ])
    })

    it('never collapses a section to zero items', () => {
      const sections = build(SUPER_ADMIN, NO_FEATURE_ROWS)
      for (const section of sections) {
        expect(section.items.length).toBeGreaterThan(0)
      }
    })
  })
})
