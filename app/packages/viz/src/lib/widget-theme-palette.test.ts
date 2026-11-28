import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DARK_TOKENS,
  LIGHT_TOKENS,
  THEME_TOKEN_NAMES,
  themeTokens,
} from './widget-theme-palette'

const css = readFileSync(join(process.cwd(), 'src', 'app', 'tokens.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const match = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`[widget-theme-palette] tokens.css has no ${selector} block`)
  return Object.fromEntries(
    [...match[1].matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])
  )
}

const root = block(':root')
const dark = block('\\.dark')

describe('the palette tracks tokens.css', () => {
  it('covers exactly the tokens a theme switch changes', () => {
    expect([...THEME_TOKEN_NAMES].sort()).toEqual(Object.keys(dark).sort())
  })

  it.each(Object.keys(dark).sort())('dark %s matches the stylesheet', (name) => {
    expect(DARK_TOKENS[name]).toBe(dark[name])
  })

  it.each(Object.keys(dark).sort())('light %s matches the stylesheet', (name) => {
    expect(LIGHT_TOKENS[name]).toBe(root[name])
  })

  it('is actually two different palettes', () => {
    expect(LIGHT_TOKENS['--background']).not.toBe(DARK_TOKENS['--background'])
  })
})

describe('themeTokens', () => {
  it('returns the dark palette for dark', () => {
    expect(themeTokens('dark')).toBe(DARK_TOKENS)
  })

  it('returns the light palette for light', () => {
    expect(themeTokens('light')).toBe(LIGHT_TOKENS)
  })

  it('only ever yields custom properties', () => {
    for (const name of Object.keys({ ...LIGHT_TOKENS, ...DARK_TOKENS })) {
      expect(name.startsWith('--')).toBe(true)
    }
  })
})
