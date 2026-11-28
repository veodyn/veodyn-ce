import type { QueryResultData } from '../types/viz-data'

export interface PublicVisualizationConfig {
  type: string
  name: string
  description: string
  options: Record<string, unknown>
}

export interface PublicVisualizationPayload {
  visualization: PublicVisualizationConfig
  data: QueryResultData | null
  status?: PublicVisualizationStatus
  retrievedAt?: string | null
}

export const PUBLIC_VISUALIZATION_STATUSES = ['fresh', 'pending', 'stale', 'unavailable'] as const

export type PublicVisualizationStatus = (typeof PUBLIC_VISUALIZATION_STATUSES)[number]

function pickStatus(root: Record<string, unknown>): PublicVisualizationStatus | undefined {
  return PUBLIC_VISUALIZATION_STATUSES.find((status) => status === root.status)
}

function pickRetrievedAt(root: Record<string, unknown>): string | null | undefined {
  const source = asRecord(root.query_result) ?? root
  const value = source === root ? root.retrievedAt : source.retrieved_at
  return typeof value === 'string' || value === null ? value : undefined
}

export const PUBLIC_VISUALIZATION_ID = 0

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function pickVisualization(root: Record<string, unknown>): Record<string, unknown> {
  return asRecord(root.visualization) ?? root
}

const MALFORMED_RESULT = Symbol('malformed result')

function pickResultData(root: Record<string, unknown>): Record<string, unknown> | null | typeof MALFORMED_RESULT {
  const nested = root.query_result
  if (nested !== undefined && nested !== null) {
    const queryResult = asRecord(nested)
    return queryResult ? presentTable(queryResult.data) : MALFORMED_RESULT
  }
  return presentTable(root.data)
}

function presentTable(value: unknown): Record<string, unknown> | null | typeof MALFORMED_RESULT {
  if (value === undefined || value === null) return null
  return asRecord(value) ?? MALFORMED_RESULT
}

export function normalizePublicVisualization(raw: unknown): PublicVisualizationPayload | null {
  const root = asRecord(raw)
  if (!root) return null

  const viz = pickVisualization(root)
  if (typeof viz.type !== 'string') return null

  const result = pickResultData(root)
  if (result === MALFORMED_RESULT) return null
  let data: QueryResultData | null = null
  if (result) {
    const columns = result.columns
    const rows = result.rows
    if (!Array.isArray(columns) || !Array.isArray(rows)) return null
    data = {
      columns: columns as QueryResultData['columns'],
      rows: rows as QueryResultData['rows'],
    }
  }

  const status = pickStatus(root)
  const retrievedAt = pickRetrievedAt(root)

  return {
    ...(status ? { status } : {}),
    ...(retrievedAt !== undefined ? { retrievedAt } : {}),
    visualization: {
      type: viz.type,
      name: typeof viz.name === 'string' ? viz.name : '',
      description: typeof viz.description === 'string' ? viz.description : '',
      options: asRecord(viz.options) ?? {},
    },
    data,
  }
}
