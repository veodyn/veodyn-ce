import type { QueryResultColumn, QueryResultData } from '@veodyn/viz/types/viz-data'

export type { QueryResultColumn, QueryResultData }


export interface MockQueryResult {
  id: number
  query_hash: string
  query: string
  data: QueryResultData
  data_source_id: number
  runtime: number
  retrieved_at: string
}
