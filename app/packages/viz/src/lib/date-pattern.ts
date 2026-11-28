import { DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT } from './format-datetime'

export interface DisplayPatterns {
  dateFormat: string
  timeFormat: string
}

export const DEFAULT_DISPLAY_PATTERNS: DisplayPatterns = {
  dateFormat: DEFAULT_DATE_FORMAT,
  timeFormat: DEFAULT_TIME_FORMAT,
}

const YEAR_TOKEN = /Y+/
const DAY_TOKEN = /D+/
const SECOND_TOKEN = /s+/

const SECOND_SEPARATOR = ':'

function dropField(pattern: string, token: RegExp): string {
  const remaining = pattern.replace(new RegExp(`[^A-Za-z]*${token.source}`), '')
  return remaining.replace(/^[^A-Za-z]+/, '').replace(/[^A-Za-z]+$/, '')
}

export function withoutYear(pattern: string): string {
  return dropField(pattern, YEAR_TOKEN)
}

export function withoutDay(pattern: string): string {
  return dropField(pattern, DAY_TOKEN)
}

export function yearOnly(pattern: string): string {
  return YEAR_TOKEN.exec(pattern)?.[0] ?? 'YYYY'
}

export function withoutSeconds(pattern: string): string {
  return dropField(pattern, SECOND_TOKEN)
}

export function withSeconds(pattern: string): string {
  if (SECOND_TOKEN.test(pattern)) return pattern
  return pattern.replace(
    /([^A-Za-z]?)(m+)/,
    (_match, separator: string, minutes: string) =>
      `${separator}${minutes}${separator || SECOND_SEPARATOR}ss`,
  )
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const MONTHS_SHORT = MONTHS_LONG.map((month) => month.slice(0, 3))

const MOMENT_TOKEN = /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|HH|H|hh|h|mm|m|ss|s|A|a/g

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatUtcPattern(ts: number, pattern: string): string {
  if (!Number.isFinite(ts)) return ''
  const date = new Date(ts)
  const hours24 = date.getUTCHours()
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12

  return pattern.replace(MOMENT_TOKEN, (token: string, literal?: string) => {
    if (literal != null) return literal
    switch (token) {
      case 'YYYY': return String(date.getUTCFullYear())
      case 'YY': return pad2(date.getUTCFullYear() % 100)
      case 'MMMM': return MONTHS_LONG[date.getUTCMonth()]
      case 'MMM': return MONTHS_SHORT[date.getUTCMonth()]
      case 'MM': return pad2(date.getUTCMonth() + 1)
      case 'M': return String(date.getUTCMonth() + 1)
      case 'DD': return pad2(date.getUTCDate())
      case 'D': return String(date.getUTCDate())
      case 'HH': return pad2(hours24)
      case 'H': return String(hours24)
      case 'hh': return pad2(hours12)
      case 'h': return String(hours12)
      case 'mm': return pad2(date.getUTCMinutes())
      case 'm': return String(date.getUTCMinutes())
      case 'ss': return pad2(date.getUTCSeconds())
      case 's': return String(date.getUTCSeconds())
      case 'A': return hours24 < 12 ? 'AM' : 'PM'
      case 'a': return hours24 < 12 ? 'am' : 'pm'
      default: return token
    }
  })
}
