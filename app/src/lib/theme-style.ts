import { CHART_PALETTE_SIZE, deriveDarkColumn, effectivePalette, normalizeHex } from '@veodyn/viz/lib/chart-palette'
import {
  DEFAULT_ACCENT,
  DEFAULT_ACCENT_DARK,
  DEFAULT_PALETTE,
  DEFAULT_PALETTE_DARK,
  type VeodynConfig,
} from '@/lib/config-schema'
import { deriveDarkAccent } from '@/lib/theme-accent'

const darkHexCache = new Map<string, string>()

const darkAccentCache = new Map<string, string>()

function normalizedEquals(a: string, b: string): boolean {
  return normalizeHex(a) === b
}

function isDefaultPalette(palette: string[]): boolean {
  return palette.length === DEFAULT_PALETTE.length && palette.every((hex, i) => normalizedEquals(hex, DEFAULT_PALETTE[i]))
}

function deriveDarkCached(lightHexes: string[]): string[] {
  const keys = lightHexes.map(normalizeHex)
  const uncached = [...new Set(keys.filter((key) => !darkHexCache.has(key)))]
  if (uncached.length > 0) {
    const derived = deriveDarkColumn(uncached)
    uncached.forEach((key, i) => darkHexCache.set(key, derived[i]))
  }
  return keys.map((key) => {
    const cached = darkHexCache.get(key)
    if (cached === undefined) {
      throw new Error(`[theme-style] derived dark color missing from cache for ${key}`)
    }
    return cached
  })
}

function darkAccentFor(accent: string): string {
  const key = normalizeHex(accent)
  if (normalizedEquals(DEFAULT_ACCENT, key)) return DEFAULT_ACCENT_DARK

  const cached = darkAccentCache.get(key)
  if (cached !== undefined) return cached

  const derived = deriveDarkAccent(key) ?? DEFAULT_ACCENT_DARK
  darkAccentCache.set(key, derived)
  return derived
}

export function themeStyle(config: Pick<VeodynConfig, 'theme'>): string {
  const palette = config.theme.chart_palette
  const light = effectivePalette(palette, CHART_PALETTE_SIZE)
  const dark = isDefaultPalette(palette) ? DEFAULT_PALETTE_DARK : deriveDarkCached(light)
  const vars = (colors: string[]) => colors.map((c, i) => `--chart-${i + 1}: ${c};`).join(' ')

  const accent = config.theme.accent
  const darkAccent = darkAccentFor(accent)

  return [
    `:root { --primary: ${accent}; --ring: ${accent}; ${vars(light)} }`,
    `.dark { --primary: ${darkAccent}; --ring: ${darkAccent}; ${vars(dark)} }`,
  ].join(' ')
}
