export interface Annotation {
  id: number
  dashboard_id: number
  widget_id: number | null
  start: string
  end: string | null
  label: string
  source: string
  created_at: string
}
