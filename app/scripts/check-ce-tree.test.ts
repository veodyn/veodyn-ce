import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { installsNoFeaturePackages } from '@/features'
import { ENTERPRISE_PATHS } from './enterprise-paths.mjs'

const SCRIPT = join(process.cwd(), 'scripts/check-ce-tree.mjs')

let fixtureRoot: string | null = null

function makeFixture(present: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'ce-tree-fixture-'))
  for (const path of present) {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), 'export const x = 1\n')
  }
  fixtureRoot = root
  return root
}

afterEach(() => {
  if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true })
  fixtureRoot = null
})

function runScript(root: string, paths: string[]) {
  return spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, CE_TREE_APP_ROOT: root, CE_TREE_PATHS_JSON: JSON.stringify(paths) },
  })
}

describe('check-ce-tree', () => {
  it('passes when none of the listed paths is present', () => {
    const root = makeFixture(['src/lib/community.ts'])
    const result = runScript(root, ['src/lib/kpi-id.ts', 'src/components/kpi'])

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('clean')
    expect(result.stdout).toContain('2 enterprise paths')
  })

  it('fails and names every path that is present, and only those', () => {
    const root = makeFixture(['src/lib/kpi-id.ts', 'src/lib/community.ts'])
    const result = runScript(root, ['src/lib/kpi-id.ts', 'src/lib/report-id.ts'])

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('src/lib/kpi-id.ts')
    expect(result.stderr).not.toContain('src/lib/report-id.ts')
    expect(result.stderr).not.toContain('src/lib/community.ts')
  })

  it('catches a whole directory coming back, not only a file', () => {
    const root = mkdtempSync(join(tmpdir(), 'ce-tree-fixture-'))
    fixtureRoot = root
    mkdirSync(join(root, 'src/components/kpi'), { recursive: true })
    const result = runScript(root, ['src/components/kpi'])

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('src/components/kpi')
  })

  it('refuses an empty path list rather than reporting it as clean', () => {
    const root = makeFixture([])
    const result = runScript(root, [])

    expect(result.status).toBe(2)
    expect(result.stderr).toContain('would check nothing')
  })

  it('reads a real list with real entries in it', () => {
    expect(ENTERPRISE_PATHS.length).toBeGreaterThan(100)
    expect(ENTERPRISE_PATHS).toContain('src/features/kpis')
    expect(ENTERPRISE_PATHS).toContain('src/app/api/reports')
    expect(ENTERPRISE_PATHS.every((path) => path.startsWith('src/'))).toBe(true)
    expect(new Set(ENTERPRISE_PATHS).size).toBe(ENTERPRISE_PATHS.length)
  })

})

describe.skipIf(!installsNoFeaturePackages())('check-ce-tree against this checkout', () => {
  it('finds no enterprise path in this tree', () => {
    const result = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    expect(result.stderr, result.stderr).toBe('')
    expect(result.status).toBe(0)
  })
})
