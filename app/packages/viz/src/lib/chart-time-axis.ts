import {
  formatUtcPattern,
  withoutDay,
  withoutSeconds,
  withoutYear,
  withSeconds,
  yearOnly,
  type DisplayPatterns,
} from './date-pattern'

export type TimeGranularity = 'second' | 'minute' | 'day' | 'month' | 'year'

export type TimeAxisContext = 'date' | 'year'

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const MS_STEPS = [
  SECOND, 5 * SECOND, 15 * SECOND, 30 * SECOND,
  MINUTE, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE,
  HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR,
  DAY, 2 * DAY, 7 * DAY, 14 * DAY,
]

const MONTH_STEPS = [1, 3, 6, 12, 24, 60, 120, 240, 600]
const COARSEST_MONTH_STEP = 600
const AVG_MONTH = 30.44 * DAY

const MAX_TICKS = 500

export function granularityForStep(stepMs: number): TimeGranularity {
  if (!Number.isFinite(stepMs) || stepMs < MINUTE) return 'second'
  if (stepMs < DAY) return 'minute'
  if (stepMs < 28 * DAY) return 'day'
  if (stepMs < 365 * DAY) return 'month'
  return 'year'
}

export function niceTimeTicks(min: number, max: number, target = 8, minStep = 0): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return []
  if (max <= min) return [min]

  const ideal = Math.max((max - min) / Math.max(target, 2), minStep)
  const step = MS_STEPS.find((candidate) => candidate >= ideal)
  return step == null ? monthTicks(min, max, ideal) : msTicks(min, max, step)
}

function msTicks(min: number, max: number, step: number): number[] {
  let tick = step <= DAY ? Math.ceil(min / step) * step : startOfUtcDay(min)
  while (tick < min) tick += step

  const ticks: number[] = []
  for (; tick <= max && ticks.length < MAX_TICKS; tick += step) ticks.push(tick)
  return ticks
}

function monthTicks(min: number, max: number, ideal: number): number[] {
  const months = MONTH_STEPS.find((candidate) => candidate * AVG_MONTH >= ideal) ?? COARSEST_MONTH_STEP
  const start = new Date(min)
  const year = start.getUTCFullYear()

  const anchor =
    months < 12
      ? { year, month: Math.ceil(start.getUTCMonth() / months) * months }
      : { year: Math.ceil(year / (months / 12)) * (months / 12), month: 0 }

  const ticks: number[] = []
  for (let i = 0; ticks.length < MAX_TICKS; i++) {
    const tick = Date.UTC(anchor.year, anchor.month + i * months, 1)
    if (tick > max) break
    if (tick >= min) ticks.push(tick)
  }
  return ticks
}

export function smallestGap(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  let smallest = 0
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1]
    if (gap > 0 && (smallest === 0 || gap < smallest)) smallest = gap
  }
  return smallest
}

function startOfUtcDay(ts: number): number {
  const date = new Date(ts)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

function tickPatternFor(granularity: TimeGranularity, patterns: DisplayPatterns): string {
  switch (granularity) {
    case 'second':
      return withSeconds(patterns.timeFormat)
    case 'minute':
      return withoutSeconds(patterns.timeFormat)
    case 'day':
      return withoutYear(patterns.dateFormat)
    case 'month':
      return withoutDay(patterns.dateFormat)
    case 'year':
      return yearOnly(patterns.dateFormat)
  }
}

export function formatDateTick(
  ts: number,
  granularity: TimeGranularity,
  patterns: DisplayPatterns,
): string {
  return formatUtcPattern(ts, tickPatternFor(granularity, patterns))
}

export function contextFor(granularity: TimeGranularity): TimeAxisContext | null {
  if (granularity === 'second' || granularity === 'minute') return 'date'
  if (granularity === 'day') return 'year'
  return null
}

function contextPatternFor(context: TimeAxisContext, patterns: DisplayPatterns): string {
  return context === 'date' ? patterns.dateFormat : yearOnly(patterns.dateFormat)
}

export function formatDateContext(
  ts: number,
  context: TimeAxisContext,
  patterns: DisplayPatterns,
): string {
  return formatUtcPattern(ts, contextPatternFor(context, patterns))
}

export function startsContextPeriod(ts: number, context: TimeAxisContext): boolean {
  if (!Number.isFinite(ts) || ts !== startOfUtcDay(ts)) return false
  if (context === 'date') return true
  const date = new Date(ts)
  return date.getUTCMonth() === 0 && date.getUTCDate() === 1
}
