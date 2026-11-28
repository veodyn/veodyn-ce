export const MAX_PLOTTED_ROWS = 800

function isNumeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function extremeIndices(rows: Record<string, unknown>[], seriesNames: string[]): Set<number> {
  const keep = new Set<number>()

  for (const name of seriesNames) {
    let lowest = Infinity
    let highest = -Infinity
    let lowestAt = -1
    let highestAt = -1

    for (let index = 0; index < rows.length; index += 1) {
      const value = rows[index][name]
      if (!isNumeric(value)) continue
      if (value < lowest) {
        lowest = value
        lowestAt = index
      }
      if (value > highest) {
        highest = value
        highestAt = index
      }
    }

    if (lowestAt >= 0) keep.add(lowestAt)
    if (highestAt >= 0) keep.add(highestAt)
  }

  return keep
}

export function downsampleRows(
  rows: Record<string, unknown>[],
  seriesNames: string[],
  maxRows: number = MAX_PLOTTED_ROWS
): Record<string, unknown>[] {
  if (maxRows < 2 || rows.length <= maxRows) return rows

  const keep = extremeIndices(rows, seriesNames)
  keep.add(0)
  keep.add(rows.length - 1)

  const remaining = maxRows - keep.size
  if (remaining > 0) {
    const step = (rows.length - 1) / (remaining + 1)
    for (let n = 1; n <= remaining; n += 1) {
      keep.add(Math.round(n * step))
    }
  }

  return [...keep].sort((a, b) => a - b).map((index) => rows[index])
}
