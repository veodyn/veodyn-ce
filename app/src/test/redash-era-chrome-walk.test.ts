import { readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findRedashEraChrome, readAppSource } from './redash-era-chrome'

const WALKED_ROOTS = ['app', 'components']
const EXCLUDED_PREFIXES = ['components/ui/']

function isGuardedSource(rel: string): boolean {
  if (!/\.tsx?$/.test(rel) || rel.includes('.test.')) return false
  return !EXCLUDED_PREFIXES.some((prefix) => rel.startsWith(prefix))
}

function guardedSources(): string[] {
  return WALKED_ROOTS.flatMap((root) =>
    readdirSync(join(process.cwd(), 'src', root), { recursive: true })
      .map((entry) => `${root}/${String(entry).split(sep).join('/')}`)
      .filter(isGuardedSource)
  ).sort()
}

describe('every app surface carries no Redash-era chrome', () => {
  const files = guardedSources()

  it('walks the pages, the components and nothing under components/ui', () => {
    expect(files.length).toBeGreaterThan(200)
    expect(files).toEqual(
      expect.arrayContaining(['app/page.tsx', 'app/admin/plugins/page.tsx', 'components/query/query-editor.tsx'])
    )
    expect(files.filter((rel) => rel.startsWith('components/ui/'))).toEqual([])
    expect(files.filter((rel) => rel.includes('.test.'))).toEqual([])
  })

  it.each(files)('%s uses only Editorial Light tokens/primitives', (rel) => {
    expect(findRedashEraChrome(readAppSource(rel))).toEqual([])
  })
})
