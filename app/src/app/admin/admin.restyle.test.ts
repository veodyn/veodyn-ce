import { readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findRedashEraChrome, readAppSource } from '@/test/redash-era-chrome'

const ADMIN = join(process.cwd(), 'src/app/admin')

const files = readdirSync(ADMIN, { recursive: true })
  .map(String)
  .filter((rel) => rel.endsWith('page.tsx'))
  .map((rel) => `app/admin/${rel.split(sep).join('/')}`)
  .sort()

describe('admin surfaces carry no Redash-era chrome', () => {
  it('finds every admin page', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
    expect(files).toEqual(expect.arrayContaining(['app/admin/plugins/page.tsx']))
  })

  it.each(files)('%s uses only Editorial Light tokens/primitives', (rel) => {
    expect(findRedashEraChrome(readAppSource(rel))).toEqual([])
  })
})
