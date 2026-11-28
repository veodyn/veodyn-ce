'use client'

import { use, useLayoutEffect } from 'react'
import { redashApi } from '@/services/api-client'
import { usePublicDashboard } from '@/hooks/use-dashboards'
import { DashboardGrid } from '@/components/dashboard/dashboard-grid'
import { USE_REAL_API } from '@/services/redash/config'
import { PageContainer } from '@/components/layout/page-container'
import { PageLoading } from '@/components/layout/page-loading'
import { PageHeader } from '@/components/layout/page-header'
import { NoData } from '@/components/ui/no-data'

export default function PublicDashboardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const { data: dashboard, isLoading } = usePublicDashboard(token)

  useLayoutEffect(() => {
    redashApi.setApiKey(token)
    return () => redashApi.setApiKey(null)
  }, [token])

  if (!USE_REAL_API) {
    return (
      <PageContainer>
        <PageHeader
          title="Shared dashboard"
          description="Connect a real query service to use share links."
        />
        <NoData message="Public dashboard view is unavailable in mock mode." />
      </PageContainer>
    )
  }

  if (isLoading) {
    return <PageLoading rows={4} label="Loading shared dashboard" />
  }

  if (!dashboard) {
    return (
      <PageContainer>
        <PageHeader title="Shared dashboard" />
        <NoData message="This dashboard is not available. The share link may have been revoked." />
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader title={dashboard.name} />
      <DashboardGrid
        widgets={dashboard.widgets}
        isEditing={false}
        onEditWidget={() => {}}
        onRemoveWidget={() => {}}
        isPublic
      />
    </PageContainer>
  )
}
