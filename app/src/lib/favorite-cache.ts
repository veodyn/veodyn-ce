interface Favoritable {
  id: number
  is_favorite?: boolean
}

function isFavoritable(value: unknown): value is Favoritable {
  return typeof value === 'object' && value !== null && typeof (value as Favoritable).id === 'number'
}

export function withFavorite(data: unknown, id: number, favorite: boolean): unknown {
  if (!data || typeof data !== 'object') return data

  const results = (data as { results?: unknown }).results
  if (Array.isArray(results)) {
    let changed = false
    const next = results.map((row) => {
      if (!isFavoritable(row) || row.id !== id) return row
      changed = true
      return { ...row, is_favorite: favorite }
    })
    return changed ? { ...data, results: next } : data
  }

  if (isFavoritable(data) && data.id === id) return { ...data, is_favorite: favorite }
  return data
}

export type VeodynFavoriteIds = Record<string, string[]>

export function withVeodynFavorite(
  data: VeodynFavoriteIds | undefined,
  kind: string,
  id: string,
  favorite: boolean
): VeodynFavoriteIds | undefined {
  if (!data) return data
  const current = data[kind] ?? []
  const has = current.includes(id)
  if (has === favorite) return data
  return {
    ...data,
    [kind]: favorite ? [...current, id] : current.filter((entry) => entry !== id),
  }
}
