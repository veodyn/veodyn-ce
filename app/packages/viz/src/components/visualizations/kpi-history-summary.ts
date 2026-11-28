import { isValid, parseISO } from 'date-fns'
import type { DisplayPatterns } from '../../lib/date-pattern'
import { formatDateTime } from '../../lib/format-datetime'
import type { MetricTarget } from '../../types/metric'
import { formatMetricValue } from '../../lib/metric-value-format'

export interface HistoryReading {
  at: string
  value: number
}

export function readingTime(at: string, patterns: DisplayPatterns): string {
  return formatDateTime(at, patterns.dateFormat, patterns.timeFormat)
}

export type TimeOrder = 'ascending' | 'unordered' | 'unknown'

export function timeOrderOf(readings: readonly { at: string }[]): TimeOrder {
  let previous = Number.NEGATIVE_INFINITY
  for (const reading of readings) {
    const at = parseISO(reading.at)
    if (!isValid(at)) return 'unknown'
    if (at.getTime() < previous) return 'unordered'
    previous = at.getTime()
  }
  return 'ascending'
}

export function historySummary(
  history: HistoryReading[],
  patterns: DisplayPatterns,
  unit?: string | null,
  target?: MetricTarget
): string {
  const first = history[0]
  const last = history[history.length - 1]
  if (!first || !last) return 'KPI history'
  const against = target ? ` Target ${formatMetricValue(target.value, unit)}.` : ''
  if (history.length === 1) {
    return (
      `KPI history: one reading, ${formatMetricValue(first.value, unit)} on ` +
      `${readingTime(first.at, patterns)}.${against}`
    )
  }
  const values = history.map((point) => point.value)
  const extremes =
    `low ${formatMetricValue(Math.min(...values), unit)}, ` +
    `high ${formatMetricValue(Math.max(...values), unit)}.`
  if (timeOrderOf(history) !== 'ascending') {
    return (
      `KPI history: ${history.length} readings, drawn in the order the query returned them ` +
      `rather than in time order. First plotted ${formatMetricValue(first.value, unit)} on ` +
      `${readingTime(first.at, patterns)}, last plotted ${formatMetricValue(last.value, unit)} on ` +
      `${readingTime(last.at, patterns)}, ${extremes}${against}`
    )
  }
  return (
    `KPI history: ${history.length} readings from ${readingTime(first.at, patterns)} to ` +
    `${readingTime(last.at, patterns)}. Started at ${formatMetricValue(first.value, unit)}, ` +
    `ended at ${formatMetricValue(last.value, unit)}, ${extremes}${against}`
  )
}
