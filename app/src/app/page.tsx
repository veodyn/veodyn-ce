'use client'

import Link from 'next/link'
import { BarChart3, LayoutDashboard, Star } from 'lucide-react'
import { useFavoriteQueries, useRecentQueries } from '@/hooks/use-queries'
import { useFavoriteDashboards } from '@/hooks/use-dashboards'
import { TimeAgo } from '@/components/shared/time-ago'
import { useConfig } from '@/components/config/config-provider'
import { AssistantWidget } from '@/components/home/assistant-widget'
import { HomeChatCard } from '@/components/home/home-chat-card'
import { Slot } from '@/features/slots'
import { HomeOmnisearch } from '@/components/home/home-omnisearch'
import { NotableChangesStrip } from '@/components/home/notable-changes-strip'
import { evenGridColumns } from '@/lib/grid-columns'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { SECTION_HEADING } from '@/lib/section-heading'

function HomeListSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="motion-safe:animate-pulse">
      <div className={`mb-2 h-3 w-32 rounded bg-muted ${SECTION_HEADING}`} />
      <div className="divide-y rounded-lg border bg-card">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between px-4 py-2.5">
            <div className="h-3.5 w-48 rounded bg-muted" />
            <div className="h-3 w-16 rounded bg-muted/60" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function HomePage() {
  const { brand, home } = useConfig()
  const favoriteQueriesQuery = useFavoriteQueries()
  const favoriteDashboardsQuery = useFavoriteDashboards()
  const recentQueriesQuery = useRecentQueries()

  const favoriteQueries = favoriteQueriesQuery.data
  const favoriteDashboards = favoriteDashboardsQuery.data
  const recentQueries = recentQueriesQuery.data

  const favoritesPending = favoriteQueriesQuery.isLoading || favoriteDashboardsQuery.isLoading

  const showFavoriteQueries = Boolean(favoriteQueries && favoriteQueries.results.length > 0)
  const showFavoriteDashboards = Boolean(favoriteDashboards && favoriteDashboards.results.length > 0)
  const favoriteCount = [showFavoriteQueries, showFavoriteDashboards].filter(Boolean).length

  return (
    <PageContainer>
      <PageHeader title={`Welcome to ${brand.name}`} description={home.tagline} />

      <div className="mb-10">
        <HomeOmnisearch />
      </div>

      <HomeChatCard />

      <NotableChangesStrip />
      <Slot id="home.aiDigest" props={{}} fallback={null} />
      <Slot id="home.reviewQueue" props={{}} fallback={null} />

      {favoritesPending ? (
        <div
          role="status"
          aria-label="Loading your favorites"
          className="mb-10 grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <HomeListSkeleton rows={5} />
          <HomeListSkeleton rows={5} />
        </div>
      ) : favoriteCount > 0 ? (
        <div className={`mb-10 grid grid-cols-1 gap-6 ${evenGridColumns(favoriteCount)}`}>
          {showFavoriteQueries && favoriteQueries && (
            <section>
              <h2 className={`mb-2 flex items-center gap-2 ${SECTION_HEADING}`}>
                <Star className="h-3.5 w-3.5 text-muted-foreground" />
                Favorite Queries
              </h2>
              <div className="divide-y rounded-lg border bg-card">
                {favoriteQueries.results.slice(0, 5).map((q) => (
                  <Link
                    key={q.id}
                    href={`/queries/${q.id}`}
                    className="flex items-center justify-between px-4 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-sm">{q.name}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      <TimeAgo date={q.updated_at} />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {showFavoriteDashboards && favoriteDashboards && (
            <section>
              <h2 className={`mb-2 flex items-center gap-2 ${SECTION_HEADING}`}>
                <Star className="h-3.5 w-3.5 text-muted-foreground" />
                Favorite Dashboards
              </h2>
              <div className="divide-y rounded-lg border bg-card">
                {favoriteDashboards.results.slice(0, 5).map((d) => (
                  <Link
                    key={d.id}
                    href={`/dashboards/${d.id}`}
                    className="flex items-center justify-between px-4 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    <div className="flex items-center gap-2">
                      <LayoutDashboard className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-sm">{d.name}</span>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      <TimeAgo date={d.updated_at} />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}

      {recentQueriesQuery.isLoading ? (
        <section role="status" aria-label="Loading recent queries" className="mb-10">
          <HomeListSkeleton rows={8} />
        </section>
      ) : recentQueries && recentQueries.results.length > 0 ? (
        <section className="mb-10">
          <h2 className={`mb-2 ${SECTION_HEADING}`}>Recent Queries</h2>
          <div className="divide-y rounded-lg border bg-card">
            {recentQueries.results.slice(0, 8).map((q) => (
              <Link
                key={q.id}
                href={`/queries/${q.id}`}
                className="flex items-center justify-between px-4 py-2.5 transition-colors hover:bg-muted/50"
              >
                <div>
                  <span className="text-sm">{q.name}</span>
                  {q.user?.name && (
                    <span className="ml-2 text-xs text-muted-foreground">by {q.user.name}</span>
                  )}
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  <TimeAgo date={q.updated_at} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <AssistantWidget />
    </PageContainer>
  )
}
