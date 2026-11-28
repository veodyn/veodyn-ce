'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Presentation, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AskAboutThis } from '@/components/chat/ask-about-this'
import { IconButton } from '@/components/shared/icon-button'
import { hasFeature } from '@/features'
import { Slot } from '@/features/slots'
import type { MockDashboard } from '@/lib/mock-data'
import { DashboardRowActions } from '../dashboard-row-actions'
import { EditDashboardButton } from './edit-dashboard-button'

interface DashboardViewActionsProps {
  dashboard: MockDashboard
  onEdit: () => void
  onShare: () => void
}

export function DashboardViewActions({ dashboard, onEdit, onShare }: DashboardViewActionsProps) {
  const router = useRouter()

  return (
    <>
      {hasFeature('wall') && (
        <Button variant="outline" render={<Link href={`/present/${dashboard.id}`} />}>
          <Presentation className="h-4 w-4" />
          Present
        </Button>
      )}
      <Slot id="dashboard.viewActions" props={{ dashboard }} fallback={null} />
      <EditDashboardButton dashboard={dashboard} onEdit={onEdit} />
      <AskAboutThis subject={{ kind: 'dashboard', dashboardId: dashboard.id }} label={dashboard.name} />
      <IconButton tooltip="Share dashboard" variant="outline" size="icon" onClick={onShare}>
        <Share2 className="h-4 w-4" />
      </IconButton>
      <DashboardRowActions
        dashboard={dashboard}
        onArchived={() => router.push('/dashboards')}
      />
    </>
  )
}
