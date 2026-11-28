import type { MockVisualization } from '@veodyn/viz/types/viz-data'

export type { MockVisualization }

export type ParameterValue = string | number | { start: string; end: string } | string[] | null

export interface MockQueryParameter {
  name: string
  title: string
  type: string
  value: ParameterValue
  enumOptions?: string
  queryId?: number
  global?: boolean
  multiValuesOptions?: { prefix: string; suffix: string; separator: string }
}

export interface MockQuery {
  id: number
  name: string
  description: string
  query: string
  data_source_id: number
  schedule: {
    interval: number | null
    time: string | null
    day_of_week: string | null
    until: string | null
  } | null
  tags: string[]
  is_archived: boolean
  is_draft: boolean
  is_favorite: boolean
  is_safe: boolean
  can_edit: boolean
  user: { id: number; name: string; email: string }
  last_modified_by: { id: number; name: string; email: string }
  visualizations: MockVisualization[]
  latest_query_data_id: number | null
  options: { parameters: MockQueryParameter[] }
  created_at: string
  updated_at: string
  retrieved_at: string
  runtime: number
  version?: number
  api_key?: string
}
