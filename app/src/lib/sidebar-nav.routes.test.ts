import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildSidebarSections } from '@/lib/sidebar-nav'

const APP_DIR = join(process.cwd(), 'src', 'app')

function routeExists(href: string): boolean {
  const segments = href.split('/').filter(Boolean)
  let dir = APP_DIR

  for (const segment of segments) {
    const exact = join(dir, segment)
    if (existsSync(exact)) {
      dir = exact
      continue
    }
    const dynamic = readdirSync(dir, { withFileTypes: true }).find(
      (entry) => entry.isDirectory() && entry.name.startsWith('[')
    )
    if (!dynamic) return false
    dir = join(dir, dynamic.name)
  }

  return ['page.tsx', 'page.ts', 'page.jsx', 'page.js'].some((file) => existsSync(join(dir, file)))
}

const sections = buildSidebarSections({
  domains: [{ key: 'rail', label: 'Rail', icon: 'train' }],
  canAccessAdmin: true,
  canViewInstanceAdmin: true,
  features: { query_snippets: true, query_drafts: true },
})
const allItems = sections.flatMap((section) => section.items)

describe('every sidebar destination is a real route', () => {
  it.each(allItems.map((item) => [item.label, item.href]))('%s goes to %s', (_label, href) => {
    expect(routeExists(href)).toBe(true)
  })

  it('checked a meaningful number of them', () => {
    expect(allItems.length).toBeGreaterThan(15)
  })

  it('recognises a route that is not there', () => {
    expect(routeExists('/folders')).toBe(false)
  })
})
