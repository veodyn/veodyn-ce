export type AlertState = 'ok' | 'triggered' | 'unknown'

export interface MockAlertDestination {
  id: number
  destination_id: number
  alert_id: number
  name: string
  type: string
}

export interface MockAlert {
  id: number
  name: string
  query_id: number
  query: { id: number; name: string; data_source_id: number }
  user: { id: number; name: string; email: string }
  options: {
    column: string
    op: string
    value: number
    selector?: string
    kpi_id?: string
    custom_subject?: string
    custom_body?: string
    muted: boolean
  }
  state: AlertState
  last_triggered_at: string | null
  rearm: number | null
  created_at: string
  updated_at: string
  destinations: MockAlertDestination[]
}
