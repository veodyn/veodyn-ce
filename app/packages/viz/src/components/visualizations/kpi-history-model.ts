import type { QueryResultData } from '../../types/viz-data'
import type { RedashKpiHistoryOptions } from '../../services/redash/visualization-options'
import type { MetricTarget, MetricThresholds } from '../../types/metric'
import type { HistoryReading } from './kpi-history-summary'

export function kpiHistoryColumns(
  options: RedashKpiHistoryOptions,
  data: QueryResultData
): { timeColumn: string; valueColumn: string } {
  return {
    timeColumn: options.timeColumn || data.columns[0]?.name || '',
    valueColumn: options.valueColumn || data.columns[1]?.name || '',
  }
}

function readingValue(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function readingAt(raw: unknown): string | null {
  if (raw == null) return null
  const at = String(raw).trim()
  return at === '' ? null : at
}

export function kpiHistoryReadings(
  options: RedashKpiHistoryOptions,
  data: QueryResultData
): HistoryReading[] {
  const { timeColumn, valueColumn } = kpiHistoryColumns(options, data)
  if (!timeColumn || !valueColumn) return []
  const readings: HistoryReading[] = []
  for (const row of data.rows) {
    const at = readingAt(row[timeColumn])
    const value = readingValue(row[valueColumn])
    if (at === null || value === null) continue
    readings.push({ at, value })
  }
  return readings
}

export function kpiHistoryTarget(options: RedashKpiHistoryOptions): MetricTarget | undefined {
  const value = options.target?.value
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const direction = options.target?.direction === 'lower-is-better' ? 'lower-is-better' : 'higher-is-better'
  return { value, direction }
}

export function kpiHistoryThresholds(
  options: RedashKpiHistoryOptions
): MetricThresholds | undefined {
  const atRisk = options.thresholds?.atRisk
  const breached = options.thresholds?.breached
  if (typeof atRisk !== 'number' || !Number.isFinite(atRisk)) return undefined
  if (typeof breached !== 'number' || !Number.isFinite(breached)) return undefined
  return { atRisk, breached }
}
