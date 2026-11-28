import type { MockDashboard, MockQuery } from '@/lib/mock-data'

export interface DiscoverItem {
  type: 'dashboard' | 'query'
  id: number
  name: string
  href: string
  isFavorite: boolean
  updatedAt: string
  score: number
}

function toItem(
  type: 'dashboard' | 'query',
  o: { id: number; name: string; is_favorite?: boolean; updated_at: string }
): DiscoverItem {
  const isFavorite = o.is_favorite ?? false
  return {
    type,
    id: o.id,
    name: o.name,
    href: type === 'dashboard' ? `/dashboards/${o.id}` : `/queries/${o.id}`,
    isFavorite,
    updatedAt: o.updated_at,
    score: Date.parse(o.updated_at) || 0,
  }
}

export function rankDiscover(
  dashboards: MockDashboard[],
  queries: MockQuery[],
  limit = 12
): DiscoverItem[] {
  const items = [
    ...dashboards.map((d) => toItem('dashboard', d)),
    ...queries.map((q) => toItem('query', q)),
  ]
  items.sort((a, b) => (a.isFavorite === b.isFavorite ? b.score - a.score : a.isFavorite ? -1 : 1))
  return items.slice(0, limit)
}
