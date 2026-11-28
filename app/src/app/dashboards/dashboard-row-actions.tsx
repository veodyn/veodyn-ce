'use client'

import { useState } from 'react'
import { Archive, ArchiveRestore } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { RowActionsMenu, type RowAction } from '@/components/shared/row-actions-menu'
import { useToast } from '@/components/shared/toast-provider'
import { useArchiveDashboard, useUnarchiveDashboard } from '@/hooks/use-dashboards'
import type { MockDashboard } from '@/lib/mock-data'
import { removalCopy } from '@/lib/removal'
import { useAuthStore } from '@/stores/auth-store'

interface DashboardRowActionsProps {
  dashboard: Pick<MockDashboard, 'id' | 'name' | 'user'>
  intent?: 'archive' | 'restore'
  onArchived?: () => void
}

export function DashboardRowActions({
  dashboard,
  intent = 'archive',
  onArchived,
}: DashboardRowActionsProps) {
  const currentUser = useAuthStore((s) => s.currentUser)
  const toast = useToast()
  const archive = useArchiveDashboard()
  const unarchive = useUnarchiveDashboard()
  const [confirming, setConfirming] = useState(false)

  const canRemove = currentUser?.canEdit(dashboard) === true

  if (!canRemove) return null

  const copy = removalCopy('dashboard', dashboard.name)

  const runArchive = () => {
    archive.mutate(dashboard.id, {
      onSuccess: () => {
        setConfirming(false)
        toast.success(`${dashboard.name} is archived`)
        onArchived?.()
      },
      onError: () => {
        setConfirming(false)
        toast.error(`Could not archive ${dashboard.name}. You must own it, or be an admin.`)
      },
    })
  }

  const runRestore = () => {
    unarchive.mutate(dashboard.id, {
      onSuccess: () => toast.success(`${dashboard.name} is back in your dashboards`),
      onError: () =>
        toast.error(`Could not restore ${dashboard.name}. You must own it, or be an admin.`),
    })
  }

  const actions: RowAction[] =
    intent === 'restore'
      ? [{ key: 'restore', label: 'Restore', icon: ArchiveRestore, onSelect: runRestore }]
      : [
          {
            key: 'archive',
            label: copy.verb,
            icon: Archive,
            onSelect: () => setConfirming(true),
            destructive: true,
          },
        ]

  return (
    <>
      <RowActionsMenu label={`Actions for ${dashboard.name}`} actions={actions} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.verb}
        isPending={archive.isPending}
        onConfirm={runArchive}
      />
    </>
  )
}
