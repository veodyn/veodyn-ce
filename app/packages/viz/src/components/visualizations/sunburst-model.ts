import type { QueryResultData } from '../../types/viz-data'
import type { RedashSunburstOptions } from '../../services/redash/visualization-options'

export interface SunburstNode {
  name: string
  value?: number
  children?: SunburstNode[]
}

interface TreeEntry {
  levels: string[]
  size: number
}

function buildTree(entries: TreeEntry[]): SunburstNode {
  const root: SunburstNode = { name: 'root', children: [] }

  for (const { levels, size } of entries) {
    let current = root
    for (const label of levels) {
      current.children = current.children ?? []
      let child = current.children.find((c) => c.name === label)
      if (!child) {
        child = { name: label }
        current.children.push(child)
      }
      current = child
    }
    current.value = (current.value ?? 0) + size
  }

  return root
}

const SEQUENCE_FIELDS = ['sequence', 'stage', 'node', 'value'] as const

function isSequenceFormat(data: QueryResultData): boolean {
  const columnNames = new Set(data.columns.map((c) => c.name))
  return SEQUENCE_FIELDS.every((field) => columnNames.has(field))
}

function buildSequenceEntries(rows: Record<string, unknown>[]): TreeEntry[] {
  const groups = new Map<string, Record<string, unknown>[]>()
  for (const row of rows) {
    const key = String(row.sequence)
    const group = groups.get(key)
    if (group) {
      group.push(row)
    } else {
      groups.set(key, [row])
    }
  }

  return Array.from(groups.values()).map((group) => {
    const sorted = [...group].sort((a, b) => Number(a.stage) - Number(b.stage))
    return {
      levels: sorted.map((row) => String(row.node ?? '')),
      size: Number(group[0]?.value) || 0,
    }
  })
}

function buildTableEntries(options: RedashSunburstOptions, data: QueryResultData): TreeEntry[] {
  const valueColumn =
    options.valueColumn ?? data.columns.find((c) => c.name === 'value')?.name ?? data.columns.at(-1)?.name
  const levelColumns = data.columns.map((c) => c.name).filter((name) => name !== valueColumn)

  return data.rows.map((row) => ({
    levels: levelColumns.map((column) => String(row[column] ?? '')).filter((label) => label !== ''),
    size: Number(row[valueColumn ?? '']) || 0,
  }))
}

export function buildSunburstModel(options: RedashSunburstOptions, data: QueryResultData): SunburstNode {
  const entries = isSequenceFormat(data) ? buildSequenceEntries(data.rows) : buildTableEntries(options, data)
  return buildTree(entries)
}
