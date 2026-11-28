import type { QueryResultData } from '../../types/viz-data'
import { getVisualization } from './registry'

export const EMPTY_QUERY_RESULT: QueryResultData = { columns: [], rows: [] }
Object.freeze(EMPTY_QUERY_RESULT.columns)
Object.freeze(EMPTY_QUERY_RESULT.rows)
Object.freeze(EMPTY_QUERY_RESULT)

export function needsQueryResult(type: string): boolean {
  return (getVisualization(type)?.needs ?? 'query-result') === 'query-result'
}

export interface VisualizationDataOptions {
  requireRows?: boolean
}

export function visualizationData(
  type: string,
  result: QueryResultData | null | undefined,
  { requireRows = false }: VisualizationDataOptions = {}
): QueryResultData | null {
  if (!needsQueryResult(type)) return result ?? EMPTY_QUERY_RESULT
  if (!result) return null
  if (requireRows && result.rows.length === 0) return null
  return result
}
