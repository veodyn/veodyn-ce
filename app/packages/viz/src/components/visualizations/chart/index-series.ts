export function indexSeries(
  rows: Record<string, unknown>[],
  xCol: string,
  seriesNames: string[],
): Record<string, unknown>[] {
  const names = seriesNames.filter((name) => name !== xCol)

  const baseMagnitudes = new Map<string, number | null>()
  for (const name of names) {
    baseMagnitudes.set(name, firstFiniteNonZeroMagnitude(rows, name))
  }

  return rows.map((row) => {
    const next: Record<string, unknown> = { ...row }
    for (const name of names) {
      next[name] = indexedValue(row[name], baseMagnitudes.get(name) ?? null)
    }
    return next
  })
}

function firstFiniteNonZeroMagnitude(rows: Record<string, unknown>[], name: string): number | null {
  for (const row of rows) {
    const value = row[name]
    if (value === null || value === undefined) continue
    const num = Number(value)
    if (Number.isFinite(num) && num !== 0) return Math.abs(num)
  }
  return null
}

function indexedValue(value: unknown, baseMagnitude: number | null): number | null {
  if (baseMagnitude === null || value === null || value === undefined) return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return (num / baseMagnitude) * 100
}
