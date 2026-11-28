import { formatUtcPattern, withSeconds, type DisplayPatterns } from './date-pattern'
import { formatAgeCompact } from './format-datetime'

const COMPACT_SUFFIXES: [number, string][] = [
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
]

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  const abs = Math.abs(value)
  for (const [threshold, suffix] of COMPACT_SUFFIXES) {
    if (abs >= threshold) {
      return `${(value / threshold).toFixed(abs >= threshold * 100 ? 0 : 1)}${suffix}`
    }
  }
  return value.toLocaleString()
}

const EXACT_NUMBER_SIGNIFICANT_DIGITS = 2

export function formatExactNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  if (Number.isInteger(value)) return String(value)
  const abs = Math.abs(value)
  if (abs >= 1) return value.toFixed(EXACT_NUMBER_SIGNIFICANT_DIGITS)
  const decimals = -Math.floor(Math.log10(abs)) - 1 + EXACT_NUMBER_SIGNIFICANT_DIGITS
  if (decimals > 100) return value.toExponential(EXACT_NUMBER_SIGNIFICANT_DIGITS - 1)
  return value.toFixed(decimals)
}

export function formatCompactLogValue(value: number): string {
  return formatCompactNumber(value)
}

export function formatAutoDetectNumber(
  value: unknown,
  options?: { prefix?: string; suffix?: string; decimals?: number },
): string {
  if (value == null || value === '') return '-'
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  const formatted =
    options?.decimals != null
      ? num.toLocaleString(undefined, { minimumFractionDigits: options.decimals, maximumFractionDigits: options.decimals })
      : num.toLocaleString()
  return `${options?.prefix ?? ''}${formatted}${options?.suffix ?? ''}`
}

const NAIVE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/

const DATE_LIKE_PATTERN = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/
const HAS_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/

export function parseDateValue(value: unknown): number | null {
  if (value == null) return null
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const str = String(value)
  const parsed = Date.parse(NAIVE_ISO_PATTERN.test(str) ? `${str.replace(' ', 'T')}Z` : str)
  return Number.isNaN(parsed) ? null : parsed
}

const DATE_SAMPLE_SIZE = 20

export interface DateColumnShape {
  isDate: boolean
  hasTime: boolean
}

export function detectDateColumn(values: unknown[]): DateColumnShape {
  let sampled = 0
  let hasTime = false
  for (const value of values) {
    if (value == null || value === '') continue
    if (!(typeof value === 'string' && DATE_LIKE_PATTERN.test(value))) return { isDate: false, hasTime: false }
    hasTime = hasTime || HAS_TIME_PATTERN.test(value)
    if (++sampled === DATE_SAMPLE_SIZE) break
  }
  return sampled === 0 ? { isDate: false, hasTime: false } : { isDate: true, hasTime }
}

export function sortRowsByDateX<T extends Record<string, unknown>>(rows: T[], xCol: string): T[] {
  const withDates = rows.map((row) => ({ row, ts: parseDateValue(row[xCol]) }))
  if (withDates.some(({ ts }) => ts == null)) return rows
  return withDates.sort((a, b) => (a.ts as number) - (b.ts as number)).map(({ row }) => row)
}

export function formatLabelValue(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'number') return formatCompactNumber(value)
  return String(value)
}

export function formatDateLabel(
  value: unknown,
  includeTime: boolean,
  patterns: DisplayPatterns,
): string {
  const ts = parseDateValue(value)
  if (ts == null) return String(value)
  if (!includeTime) return formatUtcPattern(ts, patterns.dateFormat)
  const timePattern = ts % 60_000 === 0 ? patterns.timeFormat : withSeconds(patterns.timeFormat)
  return `${formatUtcPattern(ts, patterns.dateFormat)} ${formatUtcPattern(ts, timePattern)}`
}

export function formatRelativeTime(isoDate: string | null | undefined, now: number): string {
  if (!isoDate) return 'never'
  if (Number.isNaN(Date.parse(isoDate))) return 'never'
  return formatAgeCompact(isoDate, now)
}
