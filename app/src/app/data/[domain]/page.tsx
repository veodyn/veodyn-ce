'use client'

import { use } from 'react'
import Link from 'next/link'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader } from '@/components/ui/card'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { HubCounterRow } from '@/components/catalog/hub-counter-row'
import { DatasetCard } from '@/components/catalog/dataset-card'
import { useDomainHub, useCatalog } from '@/hooks/use-catalog'
import { useDashboards } from '@/hooks/use-dashboards'
import { resolveDomainIcon } from '@/lib/sidebar-nav'
import { PageContainer } from '@/components/layout/page-container'
import { SECTION_HEADING } from '@/lib/section-heading'
import { useConfig } from '@/components/config/config-provider'

export default function DomainHubPage({ params }: { params: Promise<{ domain: string }> }) {
  const { domain } = use(params)
  const { domains } = useConfig()
  const { data: hub, isLoading, isError } = useDomainHub(domain)
  const { data: datasets, isLoading: datasetsLoading } = useCatalog()
  const { data: dashboardsPage, isLoading: dashboardsLoading } = useDashboards()

  const isConfiguredDomain = domains.some((d) => d.key === domain)
  if (!isConfiguredDomain) {
    return (
      <PageContainer>
        <NoData message="Domain not found" />
      </PageContainer>
    )
  }

  if (isLoading) {
    return (
      <PageContainer>
        <SkeletonCard />
      </PageContainer>
    )
  }

  if (isError) {
    return (
      <PageContainer>
        <NoData message="Unable to load this domain. The catalog service may be unavailable." />
      </PageContainer>
    )
  }

  if (!hub) {
    return (
      <PageContainer>
        <NoData message="Domain not found" />
      </PageContainer>
    )
  }

  if (datasetsLoading || dashboardsLoading) {
    return (
      <PageContainer>
        <SkeletonCard />
      </PageContainer>
    )
  }

  const domainIcon = { Component: resolveDomainIcon(hub.icon) }

  const resolvedDatasets = hub.datasetIds
    .map((id) => datasets?.find((d) => d.id === id))
    .filter((d): d is NonNullable<typeof d> => d != null)

  const resolvedDashboards = hub.dashboardIds.map((id) => ({
    id,
    name: dashboardsPage?.results.find((d) => d.id === id)?.name ?? `Dashboard ${id}`,
  }))

  return (
    <PageContainer>
      <div className="mb-6 flex items-center gap-3">
        <domainIcon.Component className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <PageHeader title={hub.label} className="mb-0 flex-1" />
      </div>

      <HubCounterRow counters={hub.counters} />

      <div className="mt-8">
        <h2 className={`${SECTION_HEADING} mb-3`}>Datasets</h2>
        {resolvedDatasets.length === 0 ? (
          <NoData message="No datasets in this domain." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {resolvedDatasets.map((dataset) => (
              <DatasetCard key={dataset.id} dataset={dataset} />
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <h2 className={`${SECTION_HEADING} mb-3`}>Dashboards</h2>
        {resolvedDashboards.length === 0 ? (
          <NoData message="No dashboards linked to this domain." />
        ) : (
          <div className="space-y-2">
            {resolvedDashboards.map((dashboard) => (
              <Link key={dashboard.id} href={`/dashboards/${dashboard.id}`} className="block">
                <Card className="transition-colors hover:ring-primary/50">
                  <CardHeader>
                    <h3 className="font-display font-medium">{dashboard.name}</h3>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  )
}
