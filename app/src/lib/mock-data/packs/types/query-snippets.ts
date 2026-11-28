export interface MockQuerySnippet {
  id: number
  trigger: string
  description: string
  snippet: string
  user: { id: number; name: string }
  created_at: string
  updated_at: string
}
