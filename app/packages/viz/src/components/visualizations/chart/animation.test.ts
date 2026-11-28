import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readAppSource } from '@/test/redash-era-chrome'
import { SERIES_ANIMATION } from './animation'

const ALL_MARKS = [
  'Area', 'Bar', 'Line', 'Pie', 'Scatter', 'Funnel',
  'Radar', 'RadialBar', 'Treemap', 'Sankey', 'SunburstChart',
]

const CHART_MODULES: { file: string; marks: string[]; optOut: boolean }[] = [
  { file: 'components/visualizations/chart/line-area-chart.tsx', marks: ['Area', 'Bar', 'Line'], optOut: true },
  { file: 'components/visualizations/chart/bar-chart.tsx', marks: ['Bar'], optOut: true },
  { file: 'components/visualizations/chart/pie-chart.tsx', marks: ['Pie'], optOut: true },
  { file: 'components/visualizations/chart/scatter-chart.tsx', marks: ['Scatter'], optOut: true },
  { file: 'components/visualizations/kpi-history-chart.tsx', marks: ['Line'], optOut: true },
  { file: 'components/visualizations/funnel-renderer.tsx', marks: ['Funnel'], optOut: true },
  { file: 'components/visualizations/sunburst-renderer.tsx', marks: ['SunburstChart'], optOut: true },
  { file: 'components/visualizations/sankey-renderer.tsx', marks: ['Sankey'], optOut: false },
  { file: 'components/visualizations/chart/chart-legend.tsx', marks: [], optOut: false },
  { file: 'components/visualizations/chart/chart-tooltip.tsx', marks: [], optOut: false },
]

const VISUALIZATIONS_ROOT = join(process.cwd(), 'packages/viz/src/components/visualizations')
const PACKAGE_SRC = join(process.cwd(), 'packages/viz/src')

function appPathOf(abs: string): string {
  return relative(PACKAGE_SRC, abs).split(sep).join('/')
}

function rechartsModules(): string[] {
  const found: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(abs)
        continue
      }
      if (!entry.name.endsWith('.tsx') || entry.name.includes('.test.')) continue
      if (!/from '(recharts|recharts\/.+)'/.test(readAppSource(appPathOf(abs)))) continue
      found.push(appPathOf(abs))
    }
  }
  walk(VISUALIZATIONS_ROOT)
  return found.sort()
}

function opensWith(source: string, name: string): boolean[] {
  const results: boolean[] = []
  const re = new RegExp(`<${name}\\b`, 'g')
  let match: RegExpExecArray | null
  while ((match = re.exec(source)) != null) {
    let i = match.index + match[0].length
    let depth = 0
    while (i < source.length) {
      const c = source[i]
      if (c === '{') depth += 1
      else if (c === '}') depth -= 1
      else if (c === '>' && depth === 0) break
      i += 1
    }
    results.push(/\{\.\.\.SERIES_ANIMATION\}/.test(source.slice(match.index, i)))
  }
  return results
}

function countOf(source: string, re: RegExp): number {
  return source.match(re)?.length ?? 0
}

describe('chart series opt out of the recharts draw-in animation', () => {
  it('disables animation rather than tuning its duration', () => {
    expect(SERIES_ANIMATION.isAnimationActive).toBe(false)
  })

  it('accounts for every module under visualizations that imports recharts', () => {
    expect(rechartsModules()).toEqual([...CHART_MODULES.map((m) => m.file)].sort())
  })

  it.each(CHART_MODULES)('$file opens only the marks it declares', ({ file, marks }) => {
    const source = readAppSource(file)
    const opened = ALL_MARKS.filter((mark) => opensWith(source, mark).length > 0)

    expect(opened.sort()).toEqual([...marks].sort())
  })

  it.each(CHART_MODULES)('$file spreads SERIES_ANIMATION on each mark itself', ({ file, marks, optOut }) => {
    const source = readAppSource(file)
    const elements = marks.flatMap((mark) => opensWith(source, mark).map((ok) => ({ mark, ok })))

    if (marks.length > 0) expect(elements.length).toBeGreaterThan(0)

    for (const { mark, ok } of elements) {
      expect(`<${mark}> opts out: ${ok}`).toBe(`<${mark}> opts out: ${optOut}`)
    }

    expect(countOf(source, /\{\.\.\.SERIES_ANIMATION\}/g)).toBe(optOut ? elements.length : 0)
  })
})
