import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const APP = join(__dirname, '..')

describe('the embed route reaches plugin registration', () => {
  it('registers plugins from providers.tsx', () => {
    const providers = readFileSync(join(APP, 'providers.tsx'), 'utf8')
    expect(providers).toMatch(/import\s+'@\/plugins'/)
  })

  it('wraps every route in Providers from the root layout', () => {
    const layout = readFileSync(join(APP, 'layout.tsx'), 'utf8')
    expect(layout).toMatch(/<Providers/)
    expect(layout).toMatch(/from\s+'\.\/providers'/)
  })

  it('has no embed layout that replaces the root document', () => {
    const embedDir = join(APP, 'embed')

    function layoutsIn(dir: string): string[] {
      return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return layoutsIn(path)
        return entry.name === 'layout.tsx' ? [path] : []
      })
    }

    const layouts = layoutsIn(embedDir)
    expect(layouts.length).toBeGreaterThan(0)

    for (const path of layouts) {
      expect([path, /<html/.test(readFileSync(path, 'utf8'))]).toEqual([path, false])
    }
  })
})
