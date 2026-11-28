import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const VISUALIZATION_ROOTS = [
  join(process.cwd(), 'packages', 'viz', 'src', 'components', 'visualizations'),
  join(process.cwd(), 'src', 'components', 'visualizations'),
]

function sourceOf(file: string): string {
  const root = VISUALIZATION_ROOTS.find((candidate) => existsSync(join(candidate, file)))
  return readFileSync(join(root ?? VISUALIZATION_ROOTS[0], file), 'utf8')
}

const HEX_LITERAL = /(?<!&)#[0-9a-fA-F]{3,8}\b/

function renderersOf(): string[] {
  const found: string[] = []
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), rel ? `${rel}/${entry.name}` : entry.name)
        continue
      }
      if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) {
        found.push(rel ? `${rel}/${entry.name}` : entry.name)
      }
    }
  }
  for (const root of VISUALIZATION_ROOTS) {
    if (existsSync(root)) walk(root, '')
  }
  return [...new Set(found)].sort()
}

const renderers = renderersOf()

const CHROMELESS = [
  'chart/chart-frame.tsx',
  'chart/index.tsx',
  'editors/box-plot-editor.tsx',
  'editors/details-editor.tsx',
  'editors/funnel-editor.tsx',
  'editors/heatmap-editor.tsx',
  'editors/pivot-editor.tsx',
  'editors/sankey-editor.tsx',
  'editors/table-editor.tsx',
  'heatmap-cell.tsx',
  'viz-thumbnails.tsx',
  'table-renderer.tsx',
]

describe('the files this guard walks', () => {
  it('include the renderers in the package and the editors left in the app', () => {
    expect(renderers).toEqual(expect.arrayContaining(['heatmap-renderer.tsx', 'editors/chart-editor.tsx']))
  })
})

describe('new viz renderers keep chrome on design tokens', () => {
  it.each(renderers)('%s has no hardcoded hex color literal', (file) => {
    const source = sourceOf(file)
    expect(source).not.toMatch(HEX_LITERAL)
  })

  it.each(renderers)('%s has no hardcoded rgb()/rgba()/hsl()/hsla() color literal', (file) => {
    const source = sourceOf(file)
    expect(source).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/)
  })

  it.each(renderers.filter((file) => !CHROMELESS.includes(file)))('%s references tokens or the chart-colors module', (file) => {
    const source = sourceOf(file)
    expect(
      source.includes('chart-colors') ||
        source.includes('var(--') ||
        source.includes('-muted-foreground') ||
        source.includes('text-status-')
    ).toBe(true)
  })

  it('finds every renderer', () => {
    expect(renderers.length).toBeGreaterThan(30)
  })
})

describe('the hex literal pattern', () => {
  it('does not flag an HTML entity like the close icon in chart-editor.tsx', () => {
    expect('&#10005;').not.toMatch(HEX_LITERAL)
  })

  it('still flags a real inline hex color', () => {
    expect("style={{ color: '#fff' }}").toMatch(HEX_LITERAL)
  })
})
