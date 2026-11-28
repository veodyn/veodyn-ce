import type { MockQueryParameter } from './query-types'

export interface MockDashboardWidget {
  id: number
  dashboard_id: number
  visualization?: {
    id: number
    type: string
    name: string
    description: string
    options: Record<string, unknown>
    query: {
      id: number
      name?: string
      user?: { id: number }
      data_source_id?: number
      options?: { parameters?: MockQueryParameter[] }
      latest_query_data_id?: number | null
      latest_query_data?: {
        id: number
        data: { columns: { name: string; type: string; friendly_name: string }[]; rows: Record<string, unknown>[] }
        retrieved_at?: string
      } | null
    }
  }
  text?: string
  width: number
  updated_at?: string
  options: Record<string, unknown> & {
    position: { col: number; row: number; sizeX: number; sizeY: number }
    parameterMappings?: Record<string, unknown>
    isHidden?: boolean
  }
}

export interface MockDashboard {
  id: number
  name: string
  slug: string
  tags: string[]
  is_archived: boolean
  is_draft: boolean
  is_favorite: boolean
  can_edit: boolean
  user: { id: number; name: string; email: string }
  widgets: MockDashboardWidget[]
  dashboard_filters_enabled: boolean
  created_at: string
  updated_at: string
  public_url: string | null
  api_key: string | null
  version?: number
}
