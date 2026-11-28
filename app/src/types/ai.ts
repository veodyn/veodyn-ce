export interface AiDatasetColumn {
  name: string
  type: string
  description?: string
}

export interface AiDataset {
  table: string
  columns: AiDatasetColumn[]
}

export interface GenerateSqlRequest {
  prompt: string
  dataset: AiDataset
  currentSql?: string
}

export interface GenerateSqlResponse {
  sql: string
  rationale: string
}

export type VisualAggFn = 'sum' | 'avg' | 'count' | 'min' | 'max'

export interface VisualAggregate {
  column: string
  fn: VisualAggFn
  alias: string
}

export interface VisualFilter {
  column: string
  op: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'like'
  value: string
}

export interface VisualSort {
  column: string
  dir: 'asc' | 'desc'
}

export interface VisualQuerySpec {
  dataset: string
  dimensions: string[]
  aggregates: VisualAggregate[]
  filters: VisualFilter[]
  sort: VisualSort[]
  limit: number
  chartType: string
}
