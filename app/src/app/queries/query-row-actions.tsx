'use client'

import { useState } from 'react'
import { Archive, ArchiveRestore } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { RowActionsMenu, type RowAction } from '@/components/shared/row-actions-menu'
import { useToast } from '@/components/shared/toast-provider'
import { useArchiveQuery, useUnarchiveQuery } from '@/hooks/use-queries'
import { removalCopy } from '@/lib/removal'
import { useAuthStore } from '@/stores/auth-store'
import type { MockQuery } from '@/lib/mock-data'

interface QueryRowActionsProps {
  query: MockQuery
  archived?: boolean
}

export function QueryRowActions({ query, archived = false }: QueryRowActionsProps) {
  const currentUser = useAuthStore((s) => s.currentUser)
  const archive = useArchiveQuery()
  const unarchive = useUnarchiveQuery()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)

  const canModify = currentUser?.canEdit(query) === true
  const copy = removalCopy('query', query.name)

  const restore = () => {
    unarchive.mutate(query.id, {
      onSuccess: () => toast.success(`${query.name} is back in your queries`),
      onError: () =>
        toast.error(`Could not restore ${query.name}. You must own it, or be an admin.`),
    })
  }

  const confirmArchive = () => {
    archive.mutate(query.id, {
      onSuccess: () => {
        setConfirming(false)
        toast.success(`Archived "${query.name}".`)
      },
      onError: () => {
        setConfirming(false)
        toast.error(`Could not archive "${query.name}". You must own it, or be an admin.`)
      },
    })
  }

  const actions: RowAction[] = !canModify
    ? []
    : archived
      ? [{ key: 'restore', label: 'Restore', icon: ArchiveRestore, onSelect: restore }]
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
      <RowActionsMenu label={`Actions for ${query.name}`} actions={actions} />
      {confirming && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(false)
          }}
          title={copy.title}
          description={copy.description}
          confirmLabel={copy.verb}
          isPending={archive.isPending}
          onConfirm={confirmArchive}
        />
      )}
    </>
  )
}
