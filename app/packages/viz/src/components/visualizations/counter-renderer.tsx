'use client'

import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashCounterOptions } from '../../services/redash/visualization-options'
import { formatAutoDetectNumber } from '../../lib/chart-format'
import { getVisualization } from '../../lib/visualizations'
import { SingleValue } from './single-value'

function authoredName(visualization: MockVisualization): string {
  const typeDefault = getVisualization(visualization.type)?.displayName
  const name = visualization.name?.trim() ?? ''
  return name && name !== typeDefault ? name : ''
}

interface CounterRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

export function CounterRenderer({ visualization, data }: CounterRendererProps) {
  const options = (visualization.options ?? {}) as RedashCounterOptions
  const colName = options.counterColName || data.columns[0]?.name
  const label = options.counterLabel || authoredName(visualization) || colName
  const rowNum = (options.rowNumber || 1) - 1
  const countRow = options.countRow === true

  if (!countRow && !colName) return null

  const value = countRow ? data.rows.length : data.rows[rowNum]?.[colName as string]

  const targetValue = countRow
    ? null
    : options.targetColName
      ? data.rows[rowNum]?.[options.targetColName]
      : options.targetRowNumber != null
        ? data.rows[options.targetRowNumber - 1]?.[colName as string]
        : null

  const formatOptions = {
    prefix: options.stringPrefix,
    suffix: options.stringSuffix,
    decimals: options.stringDecimal,
  }

  const formattedValue = formatAutoDetectNumber(value, formatOptions)

  let trend: 'up' | 'down' | null = null
  if (targetValue != null && value != null) {
    trend = Number(value) >= Number(targetValue) ? 'up' : 'down'
  }

  return (
    <SingleValue
      value={formattedValue}
      label={label}
      trend={
        trend && (
          <span className={trend === 'up' ? 'text-status-fresh' : 'text-status-stale'}>
            {trend === 'up' ? '▲' : '▼'} vs {formatAutoDetectNumber(targetValue, formatOptions)}
          </span>
        )
      }
    />
  )
}
