import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from './generated-registry'

const ROOT = process.cwd()
const GENERATOR = join(ROOT, 'scripts/generate-feature-registry.mjs')
const GENERATED = join(ROOT, 'src/features/generated-registry.ts')
const FEATURES_DIR = join(ROOT, 'src/features')

function generate(featuresDir?: string): string {
  const args = ['--stdout', ...(featuresDir ? ['--dir', featuresDir] : [])]
  return execFileSync('node', [GENERATOR, ...args], { encoding: 'utf8' })
}

function packageDirsOnDisk(): string[] {
  return readdirSync(FEATURES_DIR)
    .filter((name) => statSync(join(FEATURES_DIR, name)).isDirectory())
    .filter((name) => existsSync(join(FEATURES_DIR, name, 'index.ts')))
    .sort()
}

describe('the generated feature registry', () => {
  it('matches what the generator produces from the packages on disk', () => {
    expect(readFileSync(GENERATED, 'utf8')).toBe(generate())
  })

  it('registers every package directory that exists', () => {
    expect(Object.keys(FEATURES).sort()).toEqual(packageDirsOnDisk())
  })

  it('emits a valid empty registry when no feature is installed', (ctx) => {
    const empty = ctx.task.id
    const output = generate(join(ROOT, 'src/features/__nonexistent__', empty))
    expect(output).toContain('FEATURES: Record<string, FeatureDescriptor> = {}')
    expect(output).not.toMatch(/import \{ descriptor/)
  })
})

describe('the generator refuses what would silently corrupt the registry', () => {
  it('refuses a __proto__ package directory rather than letting the feature vanish from Object.keys()', () => {
    const dir = mkdtempSync(join(FEATURES_DIR, '__test_proto__'))
    try {
      mkdirSync(join(dir, '__proto__'))
      writeFileSync(
        join(dir, '__proto__', 'index.ts'),
        "export const descriptor = { id: '__proto__', nav: [], routes: [] }\n"
      )
      expect(() => generate(dir)).toThrow(/cannot be a package directory name/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses a --dir outside src/features, because its emitted imports could not resolve from there', () => {
    const outsideDir = mkdtempSync(join(tmpdir(), 'feature-registry-outside-'))
    try {
      expect(() => generate(outsideDir)).toThrow(/must point inside/)
    } finally {
      rmSync(outsideDir, { recursive: true, force: true })
    }
  })

  it('refuses --dir without --stdout, rather than overwriting the checked-in registry with an empty one', () => {
    expect(() =>
      execFileSync('node', [GENERATOR, '--dir', join(FEATURES_DIR, 'reports')], { encoding: 'utf8' })
    ).toThrow(/--dir requires --stdout/)
    expect(readFileSync(GENERATED, 'utf8')).toBe(generate())
  })
})
