import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PLUGIN_PACKAGES } from './generated-registry'

const ROOT = process.cwd()
const GENERATOR = join(ROOT, 'scripts/generate-plugin-registry.mjs')
const GENERATED = join(ROOT, 'src/plugins/generated-registry.ts')
const PLUGINS_DIR = join(ROOT, 'src/plugins')

function generate(pluginsDir?: string): string {
  const args = ['--stdout', ...(pluginsDir ? ['--dir', pluginsDir] : [])]
  return execFileSync('node', [GENERATOR, ...args], { encoding: 'utf8' })
}

function packageDirsOnDisk(): string[] {
  return readdirSync(PLUGINS_DIR)
    .filter((name) => statSync(join(PLUGINS_DIR, name)).isDirectory())
    .filter((name) => existsSync(join(PLUGINS_DIR, name, 'index.ts')))
    .sort()
}

describe('the generated plugin registry', () => {
  it('matches what the generator produces from the packages on disk', () => {
    expect(readFileSync(GENERATED, 'utf8')).toBe(generate())
  })

  it('registers every package directory that exists', () => {
    expect(Object.keys(PLUGIN_PACKAGES).sort()).toEqual(packageDirsOnDisk())
  })

  it('emits a valid empty registry when no package is installed', (ctx) => {
    const empty = ctx.task.id
    const output = generate(join(ROOT, 'src/plugins/__nonexistent__', empty))
    expect(output).toContain('PLUGIN_PACKAGES: Record<string, () => void> = {}')
    expect(output).not.toContain('import')
  })
})
