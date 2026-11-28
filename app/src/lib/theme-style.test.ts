import { describe, expect, it } from 'vitest'
import { themeStyle } from '@/lib/theme-style'
import { CHART_PALETTE_SIZE, contrast, oklch } from '@veodyn/viz/lib/chart-palette'
import { getChartPalette } from '@veodyn/viz/lib/chart-colors'
import {
  CHART_SURFACE_DARK,
  DEFAULT_ACCENT_DARK,
  DEFAULT_PALETTE_DARK,
  NEUTRAL_CONFIG,
} from '@/lib/config-schema'
import { required } from '@/lib/required'

const tenantConfig = {
  theme: {
    ...NEUTRAL_CONFIG.theme,
    accent: '#475569',
    chart_palette: ['#A9C8FF', '#0F1D3C'],
  },
}

describe('themeStyle', () => {
  it('emits a :root scope and a .dark scope', () => {
    const css = themeStyle(tenantConfig)
    expect(css).toContain(':root {')
    expect(css).toContain('.dark {')
  })

  it('emits .dark after :root, so source order lets it win the tied specificity', () => {
    const css = themeStyle(tenantConfig)
    expect(css.indexOf(':root {')).toBeLessThan(css.indexOf('.dark {'))
  })

  it('fills 8 light slots from the tenant palette, cycling a short one', () => {
    const css = themeStyle(tenantConfig)
    const root = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'))
    expect(root).toContain('--chart-1: #A9C8FF;')
    expect(root).toContain('--chart-2: #0F1D3C;')
    expect(root).toContain('--chart-3: #A9C8FF;')
    expect(root).toContain('--chart-8:')
  })

  it('derives distinct dark slots rather than repeating the light ones', () => {
    const css = themeStyle(tenantConfig)
    const dark = css.slice(css.indexOf('.dark {'))
    expect(dark).toContain('--chart-1:')
    expect(dark).not.toContain('--chart-1: #A9C8FF;')
  })

  it('no longer publishes the dead --chart-count var', () => {
    expect(themeStyle(tenantConfig)).not.toContain('--chart-count')
  })

  it('emits the accent for both scopes, so the dark scope is not left with the light accent', () => {
    const css = themeStyle(tenantConfig)
    const root = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'))
    const dark = css.slice(css.indexOf('.dark {'))

    expect(root).toContain('--primary: #475569;')
    expect(root).toContain('--ring: #475569;')
    expect(dark).toContain('--primary:')
    expect(dark).toContain('--ring:')
    expect(dark).not.toContain('--primary: #475569;')
  })

  it('gives an unmodified build the hand-picked dark accent rather than a derived one', () => {
    const dark = themeStyle(tenantConfig).slice(themeStyle(tenantConfig).indexOf('.dark {'))
    expect(dark).toContain(`--primary: ${DEFAULT_ACCENT_DARK};`)
  })

  it('re-steps a tenant accent for the dark surface instead of reusing it flat', () => {
    const branded = {
      theme: { ...NEUTRAL_CONFIG.theme, accent: '#DC2626' },
    }
    const css = themeStyle(branded)
    const dark = css.slice(css.indexOf('.dark {'))

    const emitted = /--primary: (#[0-9A-Fa-f]{6});/.exec(dark)?.[1]
    expect(emitted).toBeDefined()
    const accent = required(emitted, 'dark accent')

    expect(contrast(accent, CHART_SURFACE_DARK)).toBeGreaterThanOrEqual(4.5)
    const [, chroma] = oklch(accent)
    expect(chroma).toBeGreaterThan(0.15)
  })

  it('caps emission at CHART_PALETTE_SIZE (8) rather than emitting a slot nothing reads', () => {
    const tooLong = {
      theme: {
        ...NEUTRAL_CONFIG.theme,
        chart_palette: ['#485EA7', '#2B7E4E', '#A37AC7', '#3570A2', '#89435E', '#BF8A32', '#1D9999', '#B25630', '#111111', '#222222'],
      },
    }
    const css = themeStyle(tooLong)
    expect(css).toContain('--chart-8:')
    expect(css).not.toContain('--chart-9')
    expect(css).not.toContain('--chart-10')
  })

  it('emits exactly as many slots as the renderer resolves', () => {
    expect(CHART_PALETTE_SIZE).toBe(getChartPalette().length)
  })

  it('uses the hand-picked default dark column, not a derived one, when the tenant has not overridden the palette', () => {
    const css = themeStyle(NEUTRAL_CONFIG)
    const dark = css.slice(css.indexOf('.dark {'))
    DEFAULT_PALETTE_DARK.forEach((hex, i) => {
      expect(dark).toContain(`--chart-${i + 1}: ${hex};`)
    })
  })

  it('still recognizes the default palette pasted in lowercase, so it gets the hand-picked dark column instead of an unvalidated derived one', () => {
    const lowercaseDefaultConfig = {
      theme: {
        ...NEUTRAL_CONFIG.theme,
        chart_palette: NEUTRAL_CONFIG.theme.chart_palette.map((hex) => hex.toLowerCase()),
      },
    }
    const css = themeStyle(lowercaseDefaultConfig)
    const dark = css.slice(css.indexOf('.dark {'))
    DEFAULT_PALETTE_DARK.forEach((hex, i) => {
      expect(dark).toContain(`--chart-${i + 1}: ${hex};`)
    })
  })
})
