'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { Code2, Database, LayoutGrid, type LucideIcon } from 'lucide-react'
import { TimeAgo } from '@/components/shared/time-ago'
import { featureSearchTypes } from '@/features'
import { splitOnMatch } from '@/lib/search/highlight'
import { type CoreSearchSourceType, type SearchResultItem } from '@/services/search/types'

export const CORE_SEARCH_TYPE_ICONS: Record<CoreSearchSourceType, LucideIcon> = {
  query: Code2,
  dashboard: LayoutGrid,
  catalog: Database,
}

const ALL_SEARCH_TYPE_ICONS: Record<string, LucideIcon> = {
  ...CORE_SEARCH_TYPE_ICONS,
  ...Object.fromEntries(featureSearchTypes().map((searchType) => [searchType.type, searchType.icon])),
}

export function searchTypeIcon(type: string): LucideIcon | undefined {
  return ALL_SEARCH_TYPE_ICONS[type]
}

export function SearchResultRow({ item, query }: { item: SearchResultItem; query: string }) {
  const Icon = ALL_SEARCH_TYPE_ICONS[item.type]

  return (
    <Link
      href={item.href}
      data-search-row=""
      className="flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-foreground">
          {splitOnMatch(item.title, query).map((segment, i) =>
            segment.matched ? (
              <span key={i} className="font-semibold">
                {segment.text}
              </span>
            ) : (
              <Fragment key={i}>{segment.text}</Fragment>
            )
          )}
        </span>
        {item.subtitle ? (
          <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>
        ) : null}
      </span>
      {item.updatedAt ? (
        <TimeAgo
          date={item.updatedAt}
          className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
        />
      ) : null}
    </Link>
  )
}
