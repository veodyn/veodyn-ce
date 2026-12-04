import { describe, expect, it } from 'vitest'
import { buildImportGraph, runtimeSpecifiers, stronglyConnected, type ImportGraph } from './import-cycles'

const graph = buildImportGraph()

describe('runtime import cycles', () => {
  it('no module reaches itself through runtime imports', () => {
    expect(stronglyConnected(graph)).toEqual([])
  })
})

describe('runtime import cycles, self-checks', () => {
  it('scans both the app and the in-repo packages', () => {
    const files = [...graph.keys()]
    expect(files.filter((f) => f.startsWith('src/')).length).toBeGreaterThan(500)
    expect(files.filter((f) => f.startsWith('packages/')).length).toBeGreaterThan(50)
    expect(files.some((f) => f.includes('.test.'))).toBe(false)
  })

  it('resolves tsconfig path aliases into edges', () => {
    const aliasEdges = [...graph.values()].flat().filter((target) => target.startsWith('packages/'))
    expect(aliasEdges.length).toBeGreaterThan(0)
  })

  it('counts value imports and re-exports, and ignores type-only ones', () => {
    const source = [
      "import { a } from './value'",
      "import './side-effect'",
      "import type { T } from './type-only'",
      "import { type U, type V } from './all-inline-types'",
      "import { type W, b } from './mixed'",
      "export { c } from './re-export'",
      "export type { X } from './type-re-export'",
      "const lazy = () => import('./deferred')",
    ].join('\n')
    expect(runtimeSpecifiers('probe.ts', source)).toEqual(['./value', './side-effect', './mixed', './re-export'])
  })

  it('finds a cycle, a self-import, and nothing in an acyclic chain', () => {
    const probe: ImportGraph = new Map([
      ['a.ts', ['b.ts']],
      ['b.ts', ['c.ts']],
      ['c.ts', ['a.ts']],
      ['d.ts', ['d.ts']],
      ['e.ts', ['f.ts']],
      ['f.ts', []],
    ])
    expect(stronglyConnected(probe)).toEqual([['a.ts', 'b.ts', 'c.ts'], ['d.ts']])
  })
})
