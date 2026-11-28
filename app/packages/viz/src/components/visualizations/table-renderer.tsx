'use client'

import { QueryResultTable, applyColumnConfig } from '../query/query-result-table'
import { formatAutoDetectNumber } from '../../lib/chart-format'
import type { QueryResultData } from '../../types/viz-data'
import type { VisualizationRendererProps } from '../../lib/visualizations/plugin'
import type { RedashTableOptions } from '../../services/redash/visualization-options'
import { SingleValue } from './single-value'

const NUMERIC_COLUMN_TYPES = new Set(['integer', 'float', 'decimal'])

function singleNumber(view: QueryResultData): { value: string; label: string } | null {
  if (view.rows.length !== 1 || view.columns.length !== 1) return null
  const column = view.columns[0]
  const raw = view.rows[0][column.name]
  if (raw == null || raw === '') return null
  const isNumber = typeof raw === 'number' || (NUMERIC_COLUMN_TYPES.has(column.type) && !Number.isNaN(Number(raw)))
  if (!isNumber) return null
  return { value: formatAutoDetectNumber(raw), label: column.friendly_name }
}

export function TableRenderer({ visualization, data }: VisualizationRendererProps) {
  const options = (visualization.options ?? {}) as RedashTableOptions
  const single = singleNumber(applyColumnConfig(data, options.columns))
  if (single) return <SingleValue value={single.value} label={single.label} />
  return <QueryResultTable data={data} columns={options.columns} />
}
