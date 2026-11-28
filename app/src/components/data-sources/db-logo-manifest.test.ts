import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const MANIFEST_PATH = resolve(REPO_ROOT, 'node/tests/query_runner/db_logo_manifest.txt')
const LOGOS_DIR = resolve(REPO_ROOT, 'app/public/db-logos')

function manifestTypes(): string[] {
  if (!existsSync(MANIFEST_PATH)) return []
  return readFileSync(MANIFEST_PATH, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

describe('the db logo manifest against public/db-logos', () => {
  it('finds the manifest, so a move produces a loud failure', () => {
    expect(existsSync(MANIFEST_PATH)).toBe(true)
  })

  const types = manifestTypes()

  it('is not vacuously empty', () => {
    expect(types.length).toBeGreaterThan(30)
  })

  it.each(types)('%s has a matching PNG in public/db-logos', (type) => {
    expect(existsSync(resolve(LOGOS_DIR, `${type}.png`))).toBe(true)
  })
})
