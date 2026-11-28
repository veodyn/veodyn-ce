'use client'

import { useQuery } from '@tanstack/react-query'
import { USE_REAL_API } from '@/services/redash/config'
import * as execution from '@/services/redash/execution'
import { assertSafeSqlIdentifier } from '@/lib/sql-safety'
import type { QueryResultData, SchemaColumn } from '@/lib/mock-data'

export const TABLE_PREVIEW_ROWS = 10

export function tablePreviewSql(table: string): string {
  const safe = assertSafeSqlIdentifier(table, 'preview table', 2)
  return `SELECT *\nFROM ${safe}\nLIMIT ${TABLE_PREVIEW_ROWS}`
}

export interface TablePreview {
  data: QueryResultData
  runtime: number | null
}

interface UseTablePreviewArgs {
  dataSourceId: number
  table: string
  columns: SchemaColumn[]
  enabled: boolean
}

export function useTablePreview({ dataSourceId, table, columns, enabled }: UseTablePreviewArgs) {
  return useQuery<TablePreview>({
    queryKey: ['table-preview', dataSourceId, table],
    queryFn: async ({ signal }) => {
      const sql = tablePreviewSql(table)
      if (USE_REAL_API) {
        const result = await execution.executeAdhoc(dataSourceId, sql, { signal })
        return { data: result.data, runtime: result.runtime }
      }
      return { data: mockPreview(columns), runtime: 0.02 }
    },
    enabled: enabled && dataSourceId > 0 && table.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

function mockPreview(columns: SchemaColumn[]): QueryResultData {
  const rows = Array.from({ length: TABLE_PREVIEW_ROWS }, (_, i) =>
    Object.fromEntries(columns.map((col) => [col.name, mockValue(col, i)]))
  )
  return {
    columns: columns.map((col) => ({
      name: col.name,
      friendly_name: col.name,
      type: resultType(col.type),
    })),
    rows,
  }
}

function resultType(type: string): string {
  const t = type.toLowerCase()
  if (t.includes('datetime') || t.includes('timestamp')) return 'datetime'
  if (t.includes('date')) return 'date'
  if (t.includes('float') || t.includes('double') || t.includes('decimal')) return 'float'
  if (t.includes('int')) return 'integer'
  if (t.includes('bool')) return 'boolean'
  return 'string'
}

function mockValue(col: SchemaColumn, row: number): unknown {
  switch (resultType(col.type)) {
    case 'datetime':
    case 'date':
      return new Date(Date.UTC(2026, 0, 1, 12, row)).toISOString()
    case 'float':
      return Number((row + 1) * 1.5)
    case 'integer':
      return row + 1
    case 'boolean':
      return row % 2 === 0
    default:
      return `${col.name}-${row + 1}`
  }
}
