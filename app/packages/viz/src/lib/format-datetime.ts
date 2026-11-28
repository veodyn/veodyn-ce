import { format as formatWithPattern, isValid, parseISO } from 'date-fns'

const TOKEN_MAP: [RegExp, string][] = [
  [/YYYY/g, 'yyyy'],
  [/YY/g, 'yy'],
  [/DD/g, 'dd'],
  [/D(?![a-zA-Z])/g, 'd'],
  [/A/g, 'a'],
]

export const DEFAULT_DATE_FORMAT = 'MM/DD/YY'
export const DEFAULT_TIME_FORMAT = 'HH:mm'

export function toDateFnsPattern(pattern: string): string {
  return TOKEN_MAP.reduce((acc, [token, replacement]) => acc.replace(token, replacement), pattern)
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return isValid(value) ? value : null
  if (typeof value === 'number') {
    const fromEpoch = new Date(value)
    return isValid(fromEpoch) ? fromEpoch : null
  }
  if (typeof value !== 'string' || value.trim() === '') return null
  const parsed = parseISO(value)
  if (isValid(parsed)) return parsed
  const loose = new Date(value)
  return isValid(loose) ? loose : null
}

export function formatDate(value: unknown, pattern: string = DEFAULT_DATE_FORMAT): string {
  const date = toDate(value)
  if (!date) return value == null ? '' : String(value)
  try {
    return formatWithPattern(date, toDateFnsPattern(pattern))
  } catch {
    return formatWithPattern(date, toDateFnsPattern(DEFAULT_DATE_FORMAT))
  }
}

export type AgeUnit = 'never' | 'now' | 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'

export interface RelativeAge {
  value: number
  unit: AgeUnit
}

const DAYS_PER_MONTH = 30.44

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

export function relativeAge(value: string | number | Date | null | undefined, now: number): RelativeAge {
  const date = toDate(value)
  const then = date?.getTime()
  if (then == null || Number.isNaN(then)) return { value: 0, unit: 'never' }

  const seconds = Math.max(0, (now - then) / 1000)
  if (seconds < 10) return { value: 0, unit: 'now' }
  if (seconds < 60) return { value: Math.round(seconds), unit: 'second' }

  const minutes = seconds / 60
  if (minutes < 60) return { value: Math.round(minutes), unit: 'minute' }

  const hours = minutes / 60
  if (hours < 24) return { value: Math.round(hours), unit: 'hour' }

  const days = hours / 24
  if (days < 30) return { value: Math.floor(days), unit: 'day' }

  const months = days / DAYS_PER_MONTH
  if (months < 12) return { value: Math.max(1, Math.floor(months)), unit: 'month' }

  return { value: Math.max(1, Math.floor(days / (DAYS_PER_MONTH * 12))), unit: 'year' }
}

const COMPACT_UNIT: Record<Exclude<AgeUnit, 'now' | 'never'>, string> = {
  second: 's',
  minute: 'm',
  hour: 'h',
  day: 'd',
  month: 'mo',
  year: 'y',
}

export function formatAgeCompact(value: string | number | Date | null | undefined, now: number): string {
  const { value: n, unit } = relativeAge(value, now)
  if (unit === 'never') return 'never'
  if (unit === 'now') return 'just now'
  return `${n}${COMPACT_UNIT[unit]} ago`
}

export function formatAgeProse(value: string | number | Date | null | undefined, now: number): string {
  const { value: n, unit } = relativeAge(value, now)
  if (unit === 'never') return 'Never'
  if (unit === 'now') return 'just now'
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

export function formatCalendarDate(value: unknown, pattern: string = DEFAULT_DATE_FORMAT): string {
  if (typeof value === 'string') {
    const parts = DATE_ONLY.exec(value.trim())
    if (parts) {
      const [, year, month, day] = parts
      return formatDate(new Date(Number(year), Number(month) - 1, Number(day)), pattern)
    }
  }

  const date = toDate(value)
  if (!date) return value == null ? '' : String(value)

  return formatDate(
    new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    pattern
  )
}

export function formatDateTime(
  value: unknown,
  datePattern: string = DEFAULT_DATE_FORMAT,
  timePattern: string = DEFAULT_TIME_FORMAT
): string {
  const date = toDate(value)
  if (!date) return value == null ? '' : String(value)
  return `${formatDate(date, datePattern)} ${formatDate(date, timePattern)}`
}
