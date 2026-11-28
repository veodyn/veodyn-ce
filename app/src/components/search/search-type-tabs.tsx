'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { SearchTypeCounts } from '@/lib/search/grouping'
import { SEARCH_TABS, searchHref, type SearchTab } from '@/lib/search/url'
import { searchTypeLabel } from '@/services/search/types'

export function SearchTypeTabs({
  query,
  activeTab,
  counts,
  total,
  tag,
  tabs = SEARCH_TABS,
}: {
  query: string
  activeTab: SearchTab
  tabs?: SearchTab[]
  tag?: string
  counts?: SearchTypeCounts
  total?: number
}) {
  return (
    <nav aria-label="Filter results by type" className="flex flex-wrap items-center gap-1">
      {tabs.map((tab) => {
        const active = tab === activeTab
        const count = tab === 'all' ? total : counts?.[tab]

        return (
          <Link
            key={tab}
            href={searchHref(query, tab, tag)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-full px-3 py-1 text-sm transition-colors',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {tab === 'all' ? 'All' : (searchTypeLabel(tab) ?? tab)}
            {count !== undefined ? (
              <>
                {' '}
                <span className="ml-0.5 font-mono text-xs tabular-nums opacity-70">{count}</span>
              </>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}
