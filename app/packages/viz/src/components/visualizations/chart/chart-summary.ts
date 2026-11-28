import { formatDateLabel } from '../../../lib/chart-format'
import type { DisplayPatterns } from '../../../lib/date-pattern'
import { INDEXED_BASE_DESCRIPTION } from './axis-config'
import type { ResolvedChartConfig } from './resolve-config'

function formatXCell(value: unknown, config: ResolvedChartConfig, patterns: DisplayPatterns): string {
  if (config.xIsDatetime) return formatDateLabel(value, config.xHasTime, patterns)
  return String(value)
}

function isNumericLike(value: unknown): value is number | string {
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string') return value.trim() !== '' && Number.isFinite(Number(value))
  return false
}

function pieChartSummary(
  config: ResolvedChartConfig,
  chartData: Record<string, unknown>[],
  seriesNames: string[],
  patterns: DisplayPatterns,
): string {
  const valueCol = seriesNames[0]
  const slices = chartData.map((row) => ({
    name: formatXCell(row[config.xCol], config, patterns),
    rawValue: row[valueCol],
  }))
  const sliceCount = slices.length
  const namesSentence = `This pie chart has ${sliceCount} slice${sliceCount === 1 ? '' : 's'}: ${slices.map((s) => s.name).join(', ')}.`

  const numericSlices = slices
    .filter((s) => isNumericLike(s.rawValue))
    .map((s) => ({ name: s.name, value: Number(s.rawValue) }))

  if (numericSlices.length === 0) {
    return `${namesSentence} No numeric values are present.`
  }

  const total = numericSlices.reduce((sum, s) => sum + s.value, 0)
  const largest = numericSlices.reduce((a, b) => (b.value > a.value ? b : a))
  const shareSentence = total !== 0
    ? `${largest.name} is the largest slice at ${largest.value.toLocaleString()}, about ${Math.round((largest.value / total) * 100)} percent of the total.`
    : `${largest.name} is the largest slice at ${largest.value.toLocaleString()}.`

  return [namesSentence, shareSentence].join(' ')
}

export function chartSummary(
  config: ResolvedChartConfig,
  chartData: Record<string, unknown>[],
  seriesNames: string[],
  patterns: DisplayPatterns,
): string {
  if (chartData.length === 0) {
    return `This ${config.chartType} chart has no data.`
  }

  if (config.chartType === 'pie') {
    return pieChartSummary(config, chartData, seriesNames, patterns)
  }

  const firstX = formatXCell(chartData[0][config.xCol], config, patterns)
  const lastX = formatXCell(chartData[chartData.length - 1][config.xCol], config, patterns)

  let min = Infinity
  let max = -Infinity
  for (const row of chartData) {
    for (const name of seriesNames) {
      if (!isNumericLike(row[name])) continue
      const num = Number(row[name])
      if (num < min) min = num
      if (num > max) max = num
    }
  }

  const rangeSentence = Number.isFinite(min) && Number.isFinite(max)
    ? `The y axis ranges from ${min.toLocaleString()} to ${max.toLocaleString()}.`
    : 'No numeric y values are present.'

  const indexedSentence = config.indexed
    ? ` Values are indexed to 100 at each series' ${INDEXED_BASE_DESCRIPTION}, not the original numbers (a series that started negative reads as -100).`
    : ''

  return [
    `This ${config.chartType} chart plots ${seriesNames.join(', ')}.`,
    `The x axis runs from ${firstX} to ${lastX}.`,
    `${rangeSentence}${indexedSentence}`,
  ].join(' ')
}
