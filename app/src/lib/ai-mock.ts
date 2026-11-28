import type { AiDatasetColumn, GenerateSqlRequest, GenerateSqlResponse } from '@/types/ai'
import { assertSafeSqlIdentifier, isNumericSqlType, isSafeSqlIdentifier } from './sql-safety'

const ROW_LIMIT = 100

export function mockGenerateSql(req: GenerateSqlRequest): GenerateSqlResponse {
  const table = assertSafeSqlIdentifier(req?.dataset?.table, 'dataset table', 3)
  const columns = (Array.isArray(req?.dataset?.columns) ? req.dataset.columns : []).filter(
    (c: AiDatasetColumn) => isSafeSqlIdentifier(c?.name, 1)
  )
  const prompt = typeof req?.prompt === 'string' ? req.prompt : ''

  const dimension = columns.find((c) => !isNumericSqlType(c.type))?.name
  const measure = columns.find((c) => isNumericSqlType(c.type))?.name

  let select = '*'
  let group = ''
  let order = ''
  if (dimension && measure) {
    select = `${dimension}, sum(${measure}) AS ${measure}_total`
    group = `\nGROUP BY ${dimension}`
    order = `\nORDER BY ${measure}_total DESC`
  } else if (measure) {
    select = `sum(${measure}) AS ${measure}_total`
  } else if (dimension) {
    select = dimension
    order = `\nORDER BY ${dimension}`
  }

  return {
    sql: `SELECT ${select}\nFROM ${table}${group}${order}\nLIMIT ${ROW_LIMIT}`,
    rationale: `Generated from the prompt "${prompt}" grounded in ${table} (${columns.length} columns). Review the SQL before trusting the result.`,
  }
}
