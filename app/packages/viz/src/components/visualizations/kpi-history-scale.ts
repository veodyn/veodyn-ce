import type { MetricStatus, MetricTarget, MetricThresholds } from '../../types/metric'

const DOMAIN_PADDING = 0.08

export interface StatusBand {
  status: MetricStatus
  from: number
  to: number
}

const TARGET_TICKS = 4

function niceStep(rough: number): number {
  if (!(rough > 0) || !Number.isFinite(rough)) return 1
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const normalized = rough / magnitude
  const multiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  return multiplier * magnitude
}

export interface HistoryScale {
  domain: [number, number]
  ticks: number[]
}

export function historyScale(
  values: number[],
  target: MetricTarget,
  thresholds: MetricThresholds
): HistoryScale {
  const marks = [...values, target.value, thresholds.atRisk, thresholds.breached]
  const low = Math.min(...marks)
  const high = Math.max(...marks)
  const span = high - low || Math.abs(high) || 1
  const step = niceStep((span * (1 + 2 * DOMAIN_PADDING)) / TARGET_TICKS)
  const snapped = Math.floor((low - span * DOMAIN_PADDING) / step) * step
  const min = low >= 0 ? Math.max(0, snapped) : snapped
  const max = Math.ceil((high + span * DOMAIN_PADDING) / step) * step

  const ticks: number[] = []
  for (let i = 0; min + i * step <= max + step / 2; i += 1) {
    ticks.push(Number((min + i * step).toPrecision(12)))
  }
  return { domain: [min, max], ticks }
}

export function statusBands(
  [min, max]: [number, number],
  target: MetricTarget,
  thresholds: MetricThresholds
): StatusBand[] {
  const clamp = (value: number) => Math.min(Math.max(value, min), max)
  const breached = clamp(thresholds.breached)
  const atRisk = clamp(thresholds.atRisk)

  const bands: StatusBand[] =
    target.direction === 'higher-is-better'
      ? [
          { status: 'breached', from: min, to: breached },
          { status: 'at-risk', from: breached, to: atRisk },
          { status: 'on-track', from: atRisk, to: max },
        ]
      : [
          { status: 'on-track', from: min, to: atRisk },
          { status: 'at-risk', from: atRisk, to: breached },
          { status: 'breached', from: breached, to: max },
        ]

  return bands.filter((band) => band.to > band.from)
}

export const STATUS_FILL: Record<MetricStatus, string> = {
  'on-track': 'var(--status-fresh)',
  'at-risk': 'var(--status-stale)',
  breached: 'var(--destructive)',
  'no-data': 'var(--muted-foreground)',
}

export const BAND_OPACITY = 0.07
