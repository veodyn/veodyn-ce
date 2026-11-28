import { isSafeSqlIdentifier } from '@/lib/sql-safety'
import type { AiDataset } from '@/types/ai'
import type { SchemaTable } from '@/lib/mock-data'

const EMPTY_DATASET: AiDataset = { table: '', columns: [] }

function isNamedIn(sql: string, table: string): boolean {
  if (table.length === 0) return false
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`, 'i').test(sql)
}

function isMetadataTable(name: string): boolean {
  return name.slice(name.lastIndexOf('.') + 1).startsWith('_')
}

function toDataset(table: SchemaTable): AiDataset {
  return {
    table: table.name,
    columns: table.columns.map((column) => ({ name: column.name, type: column.type })),
  }
}

export function aiDatasetFromSchema(
  schema: readonly SchemaTable[],
  currentSql: string
): AiDataset {
  const named = schema.find((candidate) => isNamedIn(currentSql, candidate.name))
  if (named) return toDataset(named)

  const real = schema.filter((candidate) => !isMetadataTable(candidate.name))
  if (real.length === 1) return toDataset(real[0])

  return EMPTY_DATASET
}

export function groundableTables(schema: readonly SchemaTable[]): readonly SchemaTable[] {
  return schema.filter((candidate) => !isMetadataTable(candidate.name))
}


export interface GenerationSource {
  name: string
  syntax?: string | null
}

export function sqlGenerationBlockedReason(
  source: GenerationSource | null,
  dataset: AiDataset,
  schema: readonly SchemaTable[] = []
): string | null {
  if (source != null && source.syntax != null && source.syntax !== 'sql') {
    return `${source.name} takes ${source.syntax}, not SQL, so generation is off here.`
  }
  if (dataset.table === '') {
    const count = groundableTables(schema).length
    if (count > 1) {
      return `This source has ${count} tables. Name the one you want in the editor, or click it in the schema browser, and generation turns on.`
    }
    if (count === 0 && schema.length > 0) {
      return 'This source exposes no table SQL can read, so generation is off here.'
    }
  }
  if (dataset.table !== '' && !isSafeSqlIdentifier(dataset.table, 2)) {
    return `${dataset.table} is not a table SQL can read, so generation is off here.`
  }
  return null
}
