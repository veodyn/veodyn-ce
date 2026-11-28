import {
  contrast,
  hueRadians,
  normalizeHex,
  oklabToHex,
  oklch,
} from '@veodyn/viz/lib/chart-palette'
import { CHART_SURFACE_DARK } from '@/lib/config-schema'

const MIN_CONTRAST = 4.5

const SURFACE = CHART_SURFACE_DARK

const L_MIN = 0.5
const L_MAX = 0.95
const L_STEP = 0.005
const C_STEP = 0.002

const TOLERANCE = 0.02

const HUE_TOLERANCE_RADIANS = (0.5 * Math.PI) / 180

function angularDelta(a: number, b: number): number {
  const diff = Math.abs(a - b) % (2 * Math.PI)
  return diff > Math.PI ? 2 * Math.PI - diff : diff
}

function inGamut(L: number, C: number, hue: number): string | null {
  const hex = oklabToHex(L, C, hue)
  const [gotL, gotC] = oklch(hex)
  if (Math.abs(gotL - L) > TOLERANCE || Math.abs(gotC - C) > TOLERANCE) return null
  if (angularDelta(hueRadians(hex), hue) > HUE_TOLERANCE_RADIANS) return null
  return hex
}

function mostChromaAt(L: number, hue: number, want: number): string | null {
  for (let C = want; C >= 0; C -= C_STEP) {
    const hex = inGamut(L, C, hue)
    if (hex) return hex
  }
  return null
}

export function deriveDarkAccent(lightHex: string): string | null {
  const source = normalizeHex(lightHex)
  const hue = hueRadians(source)
  const [sourceL, sourceC] = oklch(source)

  for (let L = Math.max(L_MIN, sourceL); L <= L_MAX + 1e-9; L += L_STEP) {
    const candidate = mostChromaAt(L, hue, sourceC)
    if (!candidate) continue
    if (contrast(candidate, SURFACE) >= MIN_CONTRAST) return candidate
  }
  return null
}
