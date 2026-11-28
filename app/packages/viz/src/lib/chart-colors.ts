import { contrast, hexToOklab, oklabToHex } from './chart-palette'
import { DEFAULT_PALETTE } from './chart-palette-default'

const PALETTE_SIZE = 8

export function getChartPalette(): string[] {
  return Array.from({ length: PALETTE_SIZE }, (_, i) => `var(--chart-${i + 1})`)
}

interface SeriesColorOptions {
  seriesOptions?: Record<string, { color?: string }>
}

export function resolveSeriesColor(key: string, index: number, options?: SeriesColorOptions): string {
  const override = options?.seriesOptions?.[key]?.color
  if (override) return override
  const palette = getChartPalette()
  return palette[index % palette.length]
}

export const SEQ_MIN_PCT = 20

function normalize(value: number, min: number, max: number): number {
  if (max === min) return 1
  return Math.max(0, Math.min(1, (value - min) / (max - min)))
}

export function getSequentialScale(min: number, max: number) {
  if (max === min) return (): string => 'var(--chart-1)'
  return (value: number): string => {
    const pct = Math.round(SEQ_MIN_PCT + normalize(value, min, max) * (100 - SEQ_MIN_PCT))
    return `color-mix(in oklab, var(--card), var(--chart-1) ${pct}%)`
  }
}

export function readCssVarHex(name: string, fallback: string, root?: HTMLElement | null): string {
  if (typeof window === 'undefined') return fallback
  const raw = getComputedStyle(root ?? document.documentElement).getPropertyValue(name).trim()
  return raw || fallback
}

export function resolveChartHex(index: number, root?: HTMLElement | null): string {
  const fallback = DEFAULT_PALETTE[index % DEFAULT_PALETTE.length]
  return readCssVarHex(`--chart-${index + 1}`, fallback, root)
}

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = Number.parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const MUTED_FALLBACK_HEX = '#F0EDE6'
export const BORDER_FALLBACK_HEX = '#E5E1D8'
export const CARD_FALLBACK_HEX = '#FFFFFF'
export const FOREGROUND_FALLBACK_HEX = '#1C1B18'

function mixOklab(hexA: string, hexB: string, t: number): string {
  const [aL, aA, aB] = hexToOklab(hexA)
  const [bL, bA, bB] = hexToOklab(hexB)
  const L = aL + (bL - aL) * t
  const a = aA + (bA - aA) * t
  const b = aB + (bB - aB) * t
  return oklabToHex(L, Math.hypot(a, b), Math.atan2(b, a))
}

export function getSequentialScaleHex(
  min: number,
  max: number,
  root?: HTMLElement | null
): (value: number) => string {
  const cardHex = readCssVarHex('--card', CARD_FALLBACK_HEX, root)
  const chart1Hex = resolveChartHex(0, root)
  return (value: number): string => {
    const mix =
      max === min
        ? 1
        : Math.round(SEQ_MIN_PCT + normalize(value, min, max) * (100 - SEQ_MIN_PCT)) / 100
    const [r, g, b] = hexToRgb(mixOklab(cardHex, chart1Hex, mix))
    return `rgb(${r}, ${g}, ${b})`
  }
}

export function getSequentialInk(
  min: number,
  max: number,
  root?: HTMLElement | null
): (value: number) => string {
  const cardHex = readCssVarHex('--card', CARD_FALLBACK_HEX, root)
  const foregroundHex = readCssVarHex('--foreground', FOREGROUND_FALLBACK_HEX, root)
  const chart1Hex = resolveChartHex(0, root)
  return (value: number): string => {
    const mix =
      max === min
        ? 1
        : Math.round(SEQ_MIN_PCT + normalize(value, min, max) * (100 - SEQ_MIN_PCT)) / 100
    const rampHex = mixOklab(cardHex, chart1Hex, mix)
    return contrast(foregroundHex, rampHex) >= contrast(cardHex, rampHex)
      ? 'var(--foreground)'
      : 'var(--card)'
  }
}
