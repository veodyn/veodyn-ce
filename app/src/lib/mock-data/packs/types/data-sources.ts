export interface MockDataSource {
  id: number
  name: string
  type: string
  syntax: string
  paused: number
  pause_reason: string | null
  options: Record<string, unknown>
  groups: Record<string, boolean>
  created_at: string
  view_only: boolean
}
