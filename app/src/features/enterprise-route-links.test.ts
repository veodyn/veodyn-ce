import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { installsNoFeaturePackages } from './index'
import {
  FILES,
  PREFIXES,
  isSkipped,
  literalsIn,
  routeLinksIn,
  routePrefixes,
  scanTree,
  type RouteLink,
} from './enterprise-route-scan'

interface Exemption {
  file: string
  literals: string[]
  reason: string
}

const ALLOWED: Exemption[] = [
  {
    file: 'src/features/anonymous-routes.ts',
    literals: ['/reports/public/[token]'],
    reason:
      'Route MATCHING, not a link, and in one place now rather than the two it used to sit in: COMMUNITY_ANONYMOUS_ROUTES is the single classification that both the middleware gate and the app shell read, so they cannot disagree about it. It must keep working in a build with no reports package installed, because it serves people with no account at all, so it deliberately cannot come from that feature\'s registry entry. In such a build it matches nothing and costs nothing: no page is served either way, and the only difference is whether a request that was going to 404 is redirected to /login first.',
  },
  {
    file: 'src/components/captures/expected-interval-control.tsx',
    literals: ['/alerts/${capture.alertId}'],
    reason:
      'Captures are community and alerts are enterprise, and this is the one link between them: the Recipients button on a capture that is armed to alert. Rendered only when the alerts feature is installed (hasFeature, features/index.ts), so a community build shows the row one button shorter instead of offering a 404. The literal stays because the link is real wherever the destination is, and a slot would be the wrong shape for it: the feature contributes no component and no data here, and the community surface already knows the whole href.',
  },
  {
    file: 'src/app/dashboards/[dashboardId]/dashboard-view-actions.tsx',
    literals: ['/present/${dashboard.id}'],
    reason:
      'The dashboard toolbar is community and /present belongs to the wall package, which owns both /wall and /present and contributes no nav row or component of its own. Gated on hasFeature(\'wall\'), so the Present button is absent from a community build rather than dead in it. Same shape and same reasoning as the captures link above.',
  },
]

function format(link: RouteLink): string {
  return `${link.file}:${link.line} ${JSON.stringify(link.literal)}`
}

function isAllowed(link: RouteLink): boolean {
  return ALLOWED.some((entry) => entry.file === link.file && entry.literals.includes(link.literal))
}

describe.skipIf(!installsNoFeaturePackages())('enterprise routes named by community code', () => {
  it('no community module links to a route the enterprise pack takes with it', () => {
    expect(scanTree().filter((link) => !isAllowed(link)).map(format)).toEqual([])
  })
})

describe('enterprise route guard, self-checks', () => {
  it('scans real source files', () => {
    expect(FILES.length).toBeGreaterThan(0)
  })

  it('scans the community surfaces this guard was written for', () => {
    for (const file of [
      'src/app/favorites/page.tsx',
      'src/app/page.tsx',
      'src/middleware.ts',
      join('packages', 'viz', 'src', 'components', 'visualizations', 'heatmap-renderer.tsx'),
    ]) {
      expect(FILES, `${file} must be scanned`).toContain(file)
    }
  })

  it('skips a path the enterprise pack owns, and scans a community one', () => {
    expect(isSkipped(join('src', 'app', 'kpis', 'page.tsx'))).toBe(true)
    expect(isSkipped(join('src', 'lib', 'ai-digest.ts'))).toBe(true)
    expect(isSkipped(join('src', 'app', 'captures', 'page.tsx'))).toBe(false)
    expect(FILES).toContain('src/app/captures/page.tsx')
  })

  it('derives one URL prefix per enterprise route directory, and nothing from a module', () => {
    expect(PREFIXES).toEqual(expect.arrayContaining(['/kpis', '/reports', '/alerts', '/wall', '/present']))
    expect(PREFIXES.every((prefix) => prefix.startsWith('/') && !prefix.includes('.'))).toBe(true)
    expect(
      routePrefixes(['src/app/kpis', 'src/app/admin/shared-links', 'src/lib/kpi-id.ts', 'src/components/kpi'])
    ).toEqual(['/admin/shared-links', '/kpis'])
  })

  it('reads a plain string, a template literal and neither of them from a comment', () => {
    expect(literalsIn(`const href = '/kpis'`).map((l) => l.text)).toEqual(['/kpis'])
    expect(literalsIn('const href = `/kpis/${id}`').map((l) => l.text)).toEqual(['/kpis/${id}'])
    expect(literalsIn(`// a link to '/kpis' would be wrong`)).toEqual([])
    expect(literalsIn('/* a link to `/kpis` would be wrong */')).toEqual([])
    expect(literalsIn(`// the wall's own route\nconst href = '/wall'`).map((l) => l.text)).toEqual(['/wall'])
  })

  it('reports the line the literal opens on', () => {
    expect(routeLinksIn('x.ts', `const a = 1\n\nconst href = '/reports/42'`)).toEqual([
      { file: 'x.ts', line: 3, literal: '/reports/42' },
    ])
  })

  it('matches on a segment boundary, so a community route that merely starts the same passes', () => {
    expect(routeLinksIn('x.ts', `const a = '/reportsmith'\nconst b = '/kpis-archive'`)).toEqual([])
    expect(routeLinksIn('x.ts', `const a = '/reports'`).map((l) => l.literal)).toEqual(['/reports'])
    expect(routeLinksIn('x.ts', `const a = '/kpis?tag=x'`).map((l) => l.literal)).toEqual(['/kpis?tag=x'])
  })

  it('does not read a route named in a comment as a link', () => {
    const file = 'x.ts'
    const source = '// the wall mode lives at /present\nexport const GRID_HOST_BOUND = 1'
    expect(source).toContain('/present')
    expect(routeLinksIn(file, source)).toEqual([])
  })

  it('catches a link planted in a community file, naming the file, the line and the literal', () => {
    const planted = `import Link from 'next/link'\nexport const X = () => <Link href="/kpis/7" />`
    expect(routeLinksIn('src/app/page.tsx', planted).map(format)).toEqual([
      'src/app/page.tsx:2 "/kpis/7"',
    ])
  })

  it('holds no allowlist entry that has outlived what it excused', () => {
    const live = scanTree()
    for (const entry of ALLOWED) {
      expect(FILES, `${entry.file} is allowlisted but not scanned`).toContain(entry.file)
      for (const literal of entry.literals) {
        expect(
          live.some((link) => link.file === entry.file && link.literal === literal),
          `${entry.file} is allowlisted for ${JSON.stringify(literal)}, which it no longer contains`
        ).toBe(true)
      }
    }
  })

  it('gives every allowlist entry a written reason', () => {
    for (const entry of ALLOWED) {
      expect(entry.reason.length, `${entry.file} needs a reason, not just a path`).toBeGreaterThan(80)
    }
  })
})
