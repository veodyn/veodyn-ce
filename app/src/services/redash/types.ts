export interface RedashUserRef {
  id: number
  name: string
  email: string
}

export interface RedashParameter {
  name: string
  type: string
  title?: string
  value?: unknown
  enumOptions?: string
  queryId?: number
}

export interface RedashSchedule {
  interval: number
  time?: string | null
  day_of_week?: string | number | null
  until?: string | null
  disabled?: boolean
}

export interface RedashVisualization {
  id: number
  type: string
  name: string
  description: string
  options: Record<string, unknown>
  query?: {
    id: number
    name: string
    data_source_id: number
    latest_query_data_id: number | null
    latest_query_data?: RedashQueryResult | null
    user?: { id: number; name?: string; email?: string }
    options?: { parameters?: RedashParameter[] }
  }
  created_at: string
  updated_at: string
  api_key?: string
}

export interface RedashQuery {
  id: number
  name: string
  description: string | null
  query: string
  query_hash?: string
  data_source_id: number
  is_archived: boolean
  is_draft: boolean
  is_favorite: boolean
  tags: string[]
  schedule: RedashSchedule | null
  options: {
    parameters?: RedashParameter[]
    apply_auto_limit?: boolean
  }
  user: RedashUserRef
  last_modified_by?: RedashUserRef
  created_at: string
  updated_at: string
  retrieved_at: string | null
  runtime: number | null
  version?: number
  latest_query_data_id: number | null
  api_key?: string
  visualizations?: RedashVisualization[]
  can_edit?: boolean
}

export interface RedashQueryResultColumn {
  name: string
  type: string
  friendly_name: string
}

export interface RedashQueryResult {
  id: number
  query_hash: string
  query: string
  data: {
    columns: RedashQueryResultColumn[]
    rows: Record<string, unknown>[]
  }
  data_source_id: number
  runtime: number | null
  retrieved_at: string
}

export const JOB_STATUS = {
  PENDING: 1,
  STARTED: 2,
  SUCCESS: 3,
  FAILURE: 4,
  CANCELLED: 5,
} as const

export interface RedashJob {
  id: string
  status: number
  error: string
  result_id?: number | null
  query_result_id?: number | null
  updated_at?: number
}

export interface RedashExecutionResponse {
  query_result?: RedashQueryResult
  job?: RedashJob
}

export interface RedashWidget {
  id: number
  dashboard_id: number
  visualization_id?: number | null
  visualization?: RedashVisualization
  text: string
  width: number
  options: Record<string, unknown> & {
    position?: {
      col: number
      row: number
      sizeX: number
      sizeY: number
      autoHeight?: boolean
    }
    isHidden?: boolean
    parameterMappings?: Record<string, unknown>
  }
  created_at: string
  updated_at: string
}

export interface RedashDashboard {
  id: number
  name: string
  slug: string
  user_id?: number
  user?: RedashUserRef
  layout?: unknown[]
  widgets?: RedashWidget[]
  dashboard_filters_enabled: boolean
  options?: Record<string, unknown>
  is_archived: boolean
  is_draft: boolean
  is_favorite: boolean
  tags: string[]
  created_at: string
  updated_at: string
  version?: number
  public_url?: string | null
  api_key?: string
  can_edit?: boolean
}

export interface RedashPaginatedResponse<T> {
  count: number
  page: number
  page_size: number
  results: T[]
}

export interface RedashSchemaTableRaw {
  name: string
  columns: Array<string | { name: string; type?: string | null }>
}

export interface RedashSchemaResponse {
  schema?: RedashSchemaTableRaw[]
  job?: RedashJob
}

export * from '@veodyn/viz/services/redash/visualization-options'
