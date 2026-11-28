import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { declaredSlices, renderMockSlices, sliceContributions } from '../../scripts/generate-mock-slices.mjs'

const ROOT = process.cwd()
const GENERATOR = join(ROOT, 'scripts/generate-feature-registry.mjs')
const GENERATED = join(ROOT, 'src/stores/generated-mock-slices.ts')
const FEATURES_DIR = join(ROOT, 'src/features')

function generate(featuresDir: string): string {
  return execFileSync('node', [GENERATOR, '--stdout-slices', '--dir', featuresDir], { encoding: 'utf8' })
}

function packageDirsOnDisk(): string[] {
  return readdirSync(FEATURES_DIR)
    .filter((name) => statSync(join(FEATURES_DIR, name)).isDirectory())
    .filter((name) => existsSync(join(FEATURES_DIR, name, 'index.ts')))
    .sort()
}

function withPackages(packages: Record<string, string>, run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'veodyn-mock-slices-'))
  try {
    for (const [pkg, index] of Object.entries(packages)) {
      mkdirSync(join(dir, pkg))
      writeFileSync(join(dir, pkg, 'index.ts'), index)
    }
    run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function descriptorWith(specifiers: string[]): string {
  return `export const descriptor = { mockSlices: [${specifiers.map((s) => `'${s}'`).join(', ')}] }\n`
}

const RESOLVABLE_SLICE = '@/stores/capture-slice'

function withStores(modules: string[], run: (appRoot: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'veodyn-mock-slices-root-'))
  try {
    mkdirSync(join(root, 'src/stores'), { recursive: true })
    for (const name of modules) writeFileSync(join(root, 'src/stores', `${name}.ts`), 'export default () => ({})\n')
    run(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe('the generated mock-slice module', () => {
  it('matches what the generator produces from the descriptors on disk', () => {
    const expected = renderMockSlices(sliceContributions(ROOT, FEATURES_DIR, packageDirsOnDisk()))
    expect(readFileSync(GENERATED, 'utf8')).toBe(expected)
  })

  it('emits through the CLI exactly what the renderer produces', () => {
    withPackages({ kpis: descriptorWith([RESOLVABLE_SLICE]) }, (dir) => {
      expect(generate(dir)).toBe(renderMockSlices([{ pkg: 'kpis', index: 0, specifier: RESOLVABLE_SLICE }]))
    })
  })

  it('emits every declared slice once, sorted by package and then by declaration order', () => {
    withStores(['zebra-slice', 'alpha-slice', 'alpha-extra-slice'], (appRoot) => {
      withPackages(
        {
          zebra: descriptorWith(['@/stores/zebra-slice']),
          alpha: descriptorWith(['@/stores/alpha-slice', '@/stores/alpha-extra-slice']),
        },
        (dir) => {
          const output = renderMockSlices(sliceContributions(appRoot, dir, ['alpha', 'zebra']))
          const imported = [
            ...output.matchAll(/^import \S+, \{ type ContributedSliceState as \S+ \} from '(.+)'$/gm),
          ].map((match) => match[1])
          const spread = [...output.matchAll(/^ {2}\.\.\.(createSlice_\w+)\(set, get, store\),$/gm)].map((m) => m[1])
          expect(imported).toEqual(['@/stores/alpha-slice', '@/stores/alpha-extra-slice', '@/stores/zebra-slice'])
          expect(spread).toEqual(['createSlice_alpha_0', 'createSlice_alpha_1', 'createSlice_zebra_0'])
        }
      )
    })
  })

  it('emits a valid empty module when no feature is installed', () => {
    withPackages({}, (dir) => {
      const output = generate(dir)
      expect(output).toContain('export type ContributedSlices = Record<never, never>')
      expect(output).not.toMatch(/^import createSlice_/m)
      expect(output).toContain(
        'createContributedSlices: StateCreator<MockDataState, [], [], ContributedSlices> = () => ({})'
      )
    })
  })
})

describe('the generator refuses what would silently corrupt the mock store', () => {
  it('refuses a mockSlices it cannot read as a literal array, rather than emitting no slice for it', () => {
    expect(() => declaredSlices('kpis', 'const d = { mockSlices: SLICE_MODULES }')).toThrow(/not as a literal array/)
    expect(() => declaredSlices('kpis', 'const d = { mockSlices: [...BASE] }')).toThrow(/must be a single-quoted/)
    expect(() => declaredSlices('kpis', 'const d = { mockSlices: [`@/stores/kpi-slice`] }')).toThrow(
      /must be a single-quoted/
    )
  })

  it('refuses two mockSlices declarations in one descriptor rather than letting a regex pick', () => {
    expect(() =>
      declaredSlices('kpis', "const d = { mockSlices: ['@/stores/a'] }\nconst e = { mockSlices: ['@/stores/b'] }")
    ).toThrow(/declares mockSlices 2 times/)
  })

  it('reads a well-formed declaration, and an absent one as no contribution', () => {
    expect(
      declaredSlices('reports', "mockSlices: ['@/stores/report-slice', '@/stores/report-refresh-slice'],")
    ).toEqual(['@/stores/report-slice', '@/stores/report-refresh-slice'])
    expect(declaredSlices('wall', "const d = { id: 'wall', nav: [], routes: [] }")).toEqual([])
  })

  it('refuses a slice that does not live in src/stores, because the boundary guard scans package directories', () => {
    withPackages({ kpis: descriptorWith(['../kpis/kpi-slice']) }, (dir) => {
      expect(() => sliceContributions(ROOT, dir, ['kpis'])).toThrow(/not of the form '@\/stores\/<module>'/)
    })
  })

  it('refuses a specifier naming a module that does not exist, rather than deferring the typo to tsc', () => {
    withPackages({ kpis: descriptorWith(['@/stores/kpi-slize']) }, (dir) => {
      expect(() => sliceContributions(ROOT, dir, ['kpis'])).toThrow(/does not exist/)
    })
  })

  it('refuses two features claiming one slice, which would compose it twice', () => {
    withStores(['shared-slice'], (appRoot) => {
      withPackages(
        { kpis: descriptorWith(['@/stores/shared-slice']), reports: descriptorWith(['@/stores/shared-slice']) },
        (dir) => {
          expect(() => sliceContributions(appRoot, dir, ['kpis', 'reports'])).toThrow(/both declare the mock slice/)
        }
      )
    })
  })

  it('exits non-zero and names the package when a descriptor is refused', () => {
    withPackages({ kpis: descriptorWith(['@/stores/kpi-slize']) }, (dir) => {
      expect(() => generate(dir)).toThrow(/src\/features\/kpis\/index\.ts declares the mock slice/)
    })
  })

  it('imports exactly what it spreads', () => {
    const output = renderMockSlices([
      { pkg: 'my-feature', index: 0, specifier: '@/stores/a-slice' },
      { pkg: 'my-feature', index: 1, specifier: '@/stores/b-slice' },
    ])
    expect(output).toContain(
      "import createSlice_my_feature_0, { type ContributedSliceState as SliceState_my_feature_0 } from '@/stores/a-slice'"
    )
    expect(output).toContain('...createSlice_my_feature_1(set, get, store),')
    expect(output).toContain('export type ContributedSlices = SliceState_my_feature_0 & SliceState_my_feature_1')
  })
})
