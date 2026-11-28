import { afterEach, describe, expect, it, vi } from 'vitest'
import { contrast, hexToOklab, oklabToHex } from '@veodyn/viz/lib/chart-palette'
import {
  getChartPalette,
  getSequentialInk,
  getSequentialScale,
  getSequentialScaleHex,
  resolveChartHex,
  resolveSeriesColor,
  SEQ_MIN_PCT,
} from '@veodyn/viz/lib/chart-colors'
import { DEFAULT_PALETTE } from '@/lib/config-schema'

const LIGHT_TOKENS = { card: '#FFFFFF', chart1: '#485EA7', foreground: '#1C1B18' }
const DARK_TOKENS = { card: '#12161F', chart1: '#4A61AA', foreground: '#E7E9EE' }

function setTokens(tokens: { card: string; chart1: string; foreground: string }): void {
  document.documentElement.style.setProperty('--card', tokens.card)
  document.documentElement.style.setProperty('--chart-1', tokens.chart1)
  document.documentElement.style.setProperty('--foreground', tokens.foreground)
}

function clearTokens(): void {
  document.documentElement.style.removeProperty('--card')
  document.documentElement.style.removeProperty('--chart-1')
  document.documentElement.style.removeProperty('--foreground')
}

function mixOklabHex(hexA: string, hexB: string, t: number): string {
  const [aL, aA, aB] = hexToOklab(hexA)
  const [bL, bA, bB] = hexToOklab(hexB)
  const L = aL + (bL - aL) * t
  const a = aA + (bA - aA) * t
  const b = aB + (bB - aB) * t
  return oklabToHex(L, Math.hypot(a, b), Math.atan2(b, a))
}

function mixFraction(value: number, min: number, max: number): number {
  if (max === min) return 1
  const normalized = Math.max(0, Math.min(1, (value - min) / (max - min)))
  return Math.round(SEQ_MIN_PCT + normalized * (100 - SEQ_MIN_PCT)) / 100
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.style.removeProperty('--chart-count')
})

describe('chart-colors', () => {
  it('returns the same var(--chart-N) form on the server and the client (hydration-safe)', () => {
    vi.stubGlobal('window', undefined)
    const palette = getChartPalette()
    expect(palette).toEqual(Array.from({ length: 8 }, (_, i) => `var(--chart-${i + 1})`))
  })

  it('resolves live CSS vars in the browser', () => {
    const palette = getChartPalette()
    expect(palette[0]).toBe('var(--chart-1)')
  })

  it('always returns PALETTE_SIZE (8) entries', () => {
    const palette = getChartPalette()
    expect(palette).toHaveLength(8)
    expect(palette).toEqual(Array.from({ length: 8 }, (_, i) => `var(--chart-${i + 1})`))
  })

  it('no longer reads --chart-count: the slot count stays fixed regardless of the CSS var', () => {
    document.documentElement.style.setProperty('--chart-count', '3')
    const palette = getChartPalette()
    expect(palette).toHaveLength(8)
    expect(palette).toEqual(Array.from({ length: 8 }, (_, i) => `var(--chart-${i + 1})`))
  })

  it('honors an explicit per-series color override', () => {
    const color = resolveSeriesColor('Revenue', 0, { seriesOptions: { Revenue: { color: '#123456' } } })
    expect(color).toBe('#123456')
  })

  it('falls back to the palette by index when no override is given', () => {
    expect(resolveSeriesColor('A', 0)).toBe('var(--chart-1)')
  })
})

describe('resolveChartHex', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--chart-1')
  })

  it('falls back to DEFAULT_PALETTE hex when the CSS vars are not set', () => {
    expect(resolveChartHex(0)).toBe(DEFAULT_PALETTE[0])
  })

  it('returns the configured --chart-N value when the CSS var is set', () => {
    document.documentElement.style.setProperty('--chart-1', '#123456')
    expect(resolveChartHex(0)).toBe('#123456')
  })

  it('wraps the fallback index into DEFAULT_PALETTE when the var is unset', () => {
    expect(resolveChartHex(DEFAULT_PALETTE.length)).toBe(DEFAULT_PALETTE[0])
  })
})

describe('getSequentialScale (CSS vars for DOM paints)', () => {
  it('is one hue: mixes the card surface with slot 1, never a second slot', () => {
    const scale = getSequentialScale(0, 10)
    expect(scale(10)).toContain('var(--chart-1)')
    expect(scale(10)).toContain('var(--card)')
    expect(scale(5)).not.toContain('var(--chart-2)')
  })

  it('rises monotonically from the surface floor to full strength', () => {
    const scale = getSequentialScale(0, 100)
    const pct = (v: number) => {
      const match = scale(v).match(/ (\d+)%\)$/)
      if (!match) throw new Error('expected the color-mix string to end in a percentage')
      return Number(match[1])
    }
    expect(pct(0)).toBe(SEQ_MIN_PCT)
    expect(pct(100)).toBe(100)
    expect(pct(25)).toBeLessThan(pct(50))
    expect(pct(50)).toBeLessThan(pct(75))
  })

  it('clamps out-of-range values', () => {
    const scale = getSequentialScale(0, 10)
    expect(scale(20)).toBe(scale(10))
    expect(scale(-5)).toBe(scale(0))
  })

  it('returns full strength when min equals max', () => {
    expect(getSequentialScale(5, 5)(5)).toBe('var(--chart-1)')
  })
})

describe('getSequentialInk (label ink that stays legible on the ramp)', () => {
  afterEach(clearTokens)

  it('against the real light tokens, picks foreground ink at the floor and card ink at full strength, both clearing AA', () => {
    setTokens(LIGHT_TOKENS)
    const ink = getSequentialInk(0, 100)

    expect(ink(0)).toBe('var(--foreground)')
    const rampAtFloor = mixOklabHex(LIGHT_TOKENS.card, LIGHT_TOKENS.chart1, mixFraction(0, 0, 100))
    expect(contrast(LIGHT_TOKENS.foreground, rampAtFloor)).toBeGreaterThanOrEqual(4.5)

    expect(ink(100)).toBe('var(--card)')
    const rampAtFull = mixOklabHex(LIGHT_TOKENS.card, LIGHT_TOKENS.chart1, mixFraction(100, 0, 100))
    expect(contrast(LIGHT_TOKENS.card, rampAtFull)).toBeGreaterThanOrEqual(4.5)
  })

  it('against the real dark tokens, picks foreground ink across the whole range, since the ramp gets lighter as the value rises there', () => {
    setTokens(DARK_TOKENS)
    const ink = getSequentialInk(0, 100)

    for (const value of [0, 25, 50, 75, 100]) {
      expect(ink(value)).toBe('var(--foreground)')
    }
    const rampAtFull = mixOklabHex(DARK_TOKENS.card, DARK_TOKENS.chart1, mixFraction(100, 0, 100))
    expect(contrast(DARK_TOKENS.foreground, rampAtFull)).toBeGreaterThanOrEqual(4.5)
  })

  it('uses card ink when min equals max, matching the solid scale color', () => {
    setTokens(LIGHT_TOKENS)
    expect(getSequentialInk(5, 5)(5)).toBe('var(--card)')
  })

  it('on an arbitrary tenant color, picks the ink that clears AA against the OKLab-painted ramp, not the sRGB approximation of it', () => {
    const tokens = { card: '#F6F4EE', chart1: '#0601FD', foreground: '#201E1A' }
    setTokens(tokens)
    const ink = getSequentialInk(0, 100)

    const chosen = ink(50)
    const chosenHex = chosen === 'var(--foreground)' ? tokens.foreground : tokens.card
    const rampHex = mixOklabHex(tokens.card, tokens.chart1, mixFraction(50, 0, 100))

    expect(chosen).toBe('var(--foreground)')
    expect(contrast(chosenHex, rampHex)).toBeGreaterThanOrEqual(4.5)
  })

  it('measures the rounded percentage the DOM paints, not the unrounded one', () => {
    const tokens = { card: '#FFFFFF', chart1: '#A51658', foreground: '#1C1B18' }
    setTokens(tokens)

    const value = 69.375
    expect(getSequentialScale(0, 100)(value)).toContain('76%')

    const paintedHex = mixOklabHex(tokens.card, tokens.chart1, 0.76)
    const unroundedHex = mixOklabHex(tokens.card, tokens.chart1, 0.755)

    expect(contrast(tokens.card, paintedHex)).toBeGreaterThan(contrast(tokens.foreground, paintedHex))
    expect(contrast(tokens.foreground, unroundedHex)).toBeGreaterThanOrEqual(
      contrast(tokens.card, unroundedHex)
    )

    expect(getSequentialInk(0, 100)(value)).toBe('var(--card)')
  })
})

describe('getSequentialScaleHex (concrete rgb for WebGL paints)', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--chart-1')
    document.documentElement.style.removeProperty('--card')
  })

  it('interpolates from the card surface to slot 1 in oklab', () => {
    document.documentElement.style.setProperty('--card', '#000000')
    document.documentElement.style.setProperty('--chart-1', '#ffffff')
    const scale = getSequentialScaleHex(0, 100)
    expect(scale(0)).toBe('rgb(22, 22, 22)')
    expect(scale(100)).toBe('rgb(255, 255, 255)')
  })

  it('returns the full-strength color when min equals max', () => {
    document.documentElement.style.setProperty('--card', '#000000')
    document.documentElement.style.setProperty('--chart-1', '#102030')
    expect(getSequentialScaleHex(4, 4)(4)).toBe('rgb(16, 32, 48)')
  })

  it('paints the same color as the CSS ramp for the same value', () => {
    document.documentElement.style.setProperty('--card', '#FFFFFF')
    document.documentElement.style.setProperty('--chart-1', '#0601FD')

    const hexScale = getSequentialScaleHex(0, 100)
    for (const value of [0, 17, 25, 50, 69.375, 75, 100]) {
      const css = getSequentialScale(0, 100)(value)
      const pct = Number(/(\d+)%/.exec(css)?.[1])
      const expected = mixOklabHex('#FFFFFF', '#0601FD', pct / 100)
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(expected.slice(i, i + 2), 16))
      expect(hexScale(value)).toBe(`rgb(${r}, ${g}, ${b})`)
    }
  })
})
