export function matchesSearch(search: string, fields: (string | null | undefined)[]): boolean {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const haystack = fields.filter(Boolean).join(' ').toLowerCase()
  return terms.every((term) => haystack.includes(term))
}

export function narrowPage<P extends { count: number; results: unknown[] }>(
  page: P,
  search: string | undefined,
  fields: (item: P['results'][number]) => (string | null | undefined)[]
): P {
  if (!search?.trim()) return page
  const results = page.results.filter((item) => matchesSearch(search, fields(item)))
  return { ...page, count: results.length, results }
}
