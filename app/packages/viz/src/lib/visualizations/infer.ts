import type { QueryResultData } from '../../types/viz-data'
import { getVisualization } from './registry'

export function inferredVizOptions(
  type: string,
  options: Record<string, unknown>,
  data: QueryResultData
): Record<string, unknown> {
  return getVisualization(type)?.inferOptions?.(options, data) ?? options
}
