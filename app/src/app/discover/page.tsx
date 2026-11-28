'use client'

import Link from 'next/link'
import { useState } from 'react'
import { LayoutDashboard, BarChart3, Star, Compass } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { ListToolbar } from '@/components/shared/list-toolbar'
import { matchesSearch } from '@/lib/list-filter'
import { ENTITY_NAME_CLASS } from '@/lib/entity-name'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { TimeAgo } from '@/components/shared/time-ago'
import { useAllDashboards } from '@/hooks/use-dashboards'
import { useAllQueries } from '@/hooks/use-queries'
import { ListLoadError } from '@/components/shared/list-load-error'
import { rankDiscover } from '@/lib/discover'
import { PageContainer } from '@/components/layout/page-container'

export default function DiscoverPage() {
  const { data: dashboards, isLoading: dLoading, isError: dError } = useAllDashboards()
  const { data: queries, isLoading: qLoading, isError: qError } = useAllQueries()
  const isLoading = dLoading || qLoading
  const isError = dError || qError
  const truncated = dashboards?.truncated === true || queries?.truncated === true
  const [search, setSearch] = useState('')
  const ranked = rankDiscover(
    (dashboards?.results ?? []).filter((d) => matchesSearch(search, [d.name])),
    (queries?.results ?? []).filter((q) => matchesSearch(search, [q.name]))
  )

  return (
    <PageContainer>
      <PageHeader title="Discover" description="The most notable dashboards and queries across the org." />
      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchLabel="Search dashboards and queries"
        placeholder="Search Discover..."
        count={ranked.length}
        noun="item"
      />
      {truncated && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          This instance has more objects than this page reads, so the ranking
          below is drawn from part of the library. Search to narrow it.
        </p>
      )}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : isError ? (
        <ListLoadError noun="dashboards and queries" />
      ) : ranked.length === 0 ? (
        <NoData
          icon={<Compass className="h-8 w-8" />}
          message={search ? 'Nothing matches that search.' : 'Nothing to discover yet.'}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {ranked.map((item) => (
            <Link key={`${item.type}-${item.id}`} href={item.href} className="block">
              <Card className="gap-2 px-4 transition-colors hover:ring-primary/50">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {item.type === 'dashboard' ? (
                      <LayoutDashboard className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <BarChart3 className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className={`truncate ${ENTITY_NAME_CLASS}`}>{item.name}</span>
                  </div>
                  {item.isFavorite && (
                    <Star className="h-4 w-4 shrink-0 fill-favorite text-favorite" aria-label="Favorite" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{item.type === 'dashboard' ? 'Dashboard' : 'Query'}</Badge>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    <TimeAgo date={item.updatedAt} />
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  )
}
