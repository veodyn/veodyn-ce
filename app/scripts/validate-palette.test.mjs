import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SCRIPT = path.resolve('scripts/validate-palette.mjs')

function run(arg) {
  const args = arg === undefined ? [SCRIPT] : [SCRIPT, arg]
  return spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', ...args], {
    encoding: 'utf8',
    cwd: path.dirname(SCRIPT),
  })
}

describe('validate-palette CLI', () => {
  it('exits 0 and prints OK for both shipped defaults with no argument', () => {
    const result = run(undefined)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Palette (light, surface #FFFFFF): OK')
    expect(result.stdout).toContain('Palette (dark, surface #12161F): OK')
  })

  it('exits 1 and reports the failing checks for a known-bad palette', () => {
    const result = run('#41569E,#7A4E9E')
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('FAILED')
    expect(result.stdout).toContain('[FAIL] CVD separation')
  })

  it('exits 1 with a readable message, not a stack trace, on a malformed hex', () => {
    const result = run('notahex')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('not a #rgb or #rrggbb hex color')
    expect(result.stderr).not.toContain(' at ')
    expect(result.stderr).not.toContain('file://')
  })

  it('exits 1 with a readable message on an empty-string argument, rather than falling back to the defaults', () => {
    const result = run('')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('No colors given')
    expect(result.stdout).not.toContain('Palette (light, surface #FFFFFF): OK')
  })

  it('checks the derived dark column too, and reports it separately from the light column', () => {
    const result = run('#6825AD,#2B64D0')
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('Light column (as given)')
    expect(result.stdout).toContain('Palette (light, surface #FFFFFF): OK')
    expect(result.stdout).toContain('Dark column (derived from the light column)')
    expect(result.stdout).toContain('Palette (dark, surface #12161F): FAILED')
    expect(result.stdout).toContain('#7332BA')
  })

  it('fails a one-color custom palette instead of passing it as a single slot', () => {
    const result = run('#485EA7')
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('FAILED')
    expect(result.stdout).toContain('[FAIL] CVD separation')
  })

  it('ignores a 9th custom color rather than validating a slot nothing renders', () => {
    const result = run('#485EA7,#2B7E4E,#A37AC7,#3570A2,#89435E,#BF8A32,#1D9999,#B25630,#7A7A7A')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Palette (light, surface #FFFFFF): OK')
    expect(result.stdout).not.toContain('#7A7A7A')
  })
})
