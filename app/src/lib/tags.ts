export const RESERVED_PREFIX = 'domain:'

export interface TagSuggestion {
  name: string
  count: number
}

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function isReserved(tag: string): boolean {
  return tag.startsWith(RESERVED_PREFIX)
}

export function visibleTags(tags: string[]): string[] {
  return tags.filter((tag) => !isReserved(tag))
}

export type TagCandidate =
  | { source: 'vocabulary'; value: string }
  | { source: 'typed'; value: string }

export function resolveTagCandidate(candidate: TagCandidate): string {
  if (candidate.source === 'vocabulary') {
    return normalizeTag(candidate.value) ? candidate.value : ''
  }
  return normalizeTag(candidate.value)
}

export function mergeTagCounts(sources: TagSuggestion[][]): TagSuggestion[] {
  const counts = new Map<string, number>()
  for (const source of sources) {
    for (const { name, count } of source) {
      if (!name || isReserved(name)) continue
      counts.set(name, (counts.get(name) ?? 0) + (Number.isFinite(count) ? count : 0))
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export function countTags(items: readonly unknown[]): TagSuggestion[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    const tags = (item as { tags?: unknown })?.tags
    if (!Array.isArray(tags)) continue
    for (const tag of tags) {
      if (typeof tag !== 'string' || !tag) continue
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count }))
}
