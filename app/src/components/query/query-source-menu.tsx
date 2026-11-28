'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  MoreHorizontal, GitFork, Archive, Users, PenLine, Clock, Key,
  LayoutDashboard, Shield,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useConfig } from '@/components/config/config-provider'
import { useForkQuery, useArchiveQuery, useUpdateQuery } from '@/hooks/use-queries'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { useToast } from '@/components/shared/toast-provider'
import { removalCopy } from '@/lib/removal'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { MockQuery } from '@/lib/mock-data'

interface QuerySourceMenuProps {
  query: MockQuery
  onOpenSchedule: () => void
  onOpenApiKey: () => void
  onOpenAddToDashboard: () => void
  onOpenPermissions: () => void
}

export function QuerySourceMenu({
  query,
  onOpenSchedule,
  onOpenApiKey,
  onOpenAddToDashboard,
  onOpenPermissions,
}: QuerySourceMenuProps) {
  const router = useRouter()
  const currentUser = useAuthStore((s) => s.currentUser)
  const draftsEnabled = useConfig().features.query_drafts
  const forkQuery = useForkQuery()
  const archiveQuery = useArchiveQuery()
  const updateQuery = useUpdateQuery()
  const toast = useToast()
  const [confirmingArchive, setConfirmingArchive] = useState(false)

  const canEdit = query.can_edit || currentUser?.isAdmin
  const canArchive = currentUser?.canEdit(query) === true
  const isShared = !query.is_draft
  const archiveCopy = removalCopy('query', query.name)

  const handleFork = async () => {
    const forked = await forkQuery.mutateAsync(query.id)
    if (!draftsEnabled) await updateQuery.mutateAsync({ id: forked.id, is_draft: false })
    router.push(`/queries/${forked.id}/source`)
  }

  const confirmArchive = () => {
    archiveQuery.mutate(query.id, {
      onSuccess: () => {
        setConfirmingArchive(false)
        toast.success(`Archived "${query.name}".`)
        router.push('/queries')
      },
      onError: () => {
        setConfirmingArchive(false)
        toast.error(`Could not archive "${query.name}". You must own it, or be an admin.`)
      },
    })
  }

  const handleToggleDraft = () => {
    updateQuery.mutate({ id: query.id, is_draft: isShared })
  }

  const shareItem = isShared
    ? { label: 'Make it a draft', icon: PenLine }
    : { label: 'Share with the team', icon: Users }

  const menuItems = [
    { label: 'Fork', icon: GitFork, onClick: handleFork, show: true },
    { ...shareItem, onClick: handleToggleDraft, show: canEdit && draftsEnabled },
    { label: 'Schedule', icon: Clock, onClick: onOpenSchedule, show: canEdit },
    { label: 'API Key', icon: Key, onClick: onOpenApiKey, show: canEdit },
    { label: 'Add to Dashboard', icon: LayoutDashboard, onClick: onOpenAddToDashboard, show: true },
    { label: 'Permissions', icon: Shield, onClick: onOpenPermissions, show: canEdit },
    {
      label: 'Archive',
      icon: Archive,
      onClick: () => setConfirmingArchive(true),
      show: canArchive,
      destructive: true,
    },
  ]

  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                aria-label="Query actions"
                render={<Button variant="outline" size="icon-lg" />}
              />
            }
          >
            <MoreHorizontal className="h-4 w-4" />
          </TooltipTrigger>
          <TooltipContent>Query actions</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="min-w-[180px]">
          {menuItems.filter((item) => item.show).map((item) => (
            <DropdownMenuItem
              key={item.label}
              onClick={item.onClick}
              variant={item.destructive ? 'destructive' : 'default'}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {confirmingArchive && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmingArchive(false)
          }}
          title={archiveCopy.title}
          description={archiveCopy.description}
          confirmLabel={archiveCopy.verb}
          isPending={archiveQuery.isPending}
          onConfirm={confirmArchive}
        />
      )}
    </>
  )
}
