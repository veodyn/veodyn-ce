'use client'

import Link from 'next/link'
import { RefreshCw, ExternalLink, Trash2, Expand, MessageSquarePlus, Pencil } from 'lucide-react'
import { AskAboutThis } from '@/components/chat/ask-about-this'
import { IconButton } from '@/components/shared/icon-button'
import type { ChatThreadSubject } from '@/lib/chat/wire'
import { ANNOTATIONS_SUPPORTED } from '@/services/redash/annotations'
import { WidgetFreshness, WidgetRunAge } from './widget-freshness'

interface WidgetControlsProps {
  now: number | null
  retrievedAt: string | undefined
  onRefresh: () => void
  refreshing: boolean
  onExpand: () => void
  onAnnotate: () => void
  canEdit: boolean
  onEdit: () => void
  queryId: number
  isPublic: boolean
  isEditing: boolean
  onRemove?: () => void
  ask?: { subject: ChatThreadSubject; label: string }
}

export function WidgetControls({
  now,
  retrievedAt,
  onRefresh,
  refreshing,
  onExpand,
  onAnnotate,
  canEdit,
  onEdit,
  queryId,
  isPublic,
  isEditing,
  onRemove,
  ask,
}: WidgetControlsProps) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      {isPublic ? (
        <WidgetRunAge retrievedAt={retrievedAt} now={now} />
      ) : (
        <WidgetFreshness queryId={queryId} retrievedAt={retrievedAt} now={now} />
      )}
      <IconButton
        tooltip="Refresh"
        variant="ghost"
        size="icon-sm"
        onClick={onRefresh}
        disabled={refreshing}
      >
        <RefreshCw className={`h-3.5 w-3.5 text-muted-foreground ${refreshing ? 'animate-spin' : ''}`} />
      </IconButton>
      <IconButton tooltip="Expand" variant="ghost" size="icon-sm" onClick={onExpand}>
        <Expand className="h-3.5 w-3.5 text-muted-foreground" />
      </IconButton>
      {ANNOTATIONS_SUPPORTED && !isPublic && (
        <IconButton tooltip="Annotate" variant="ghost" size="icon-sm" onClick={onAnnotate}>
          <MessageSquarePlus className="h-3.5 w-3.5 text-muted-foreground" />
        </IconButton>
      )}
      {canEdit && (
        <IconButton tooltip="Edit visualization" variant="ghost" size="icon-sm" onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
        </IconButton>
      )}
      {!isPublic && (
        <IconButton
          tooltip="Open query"
          variant="ghost"
          size="icon-sm"
          render={<Link href={`/queries/${queryId}`} />}
        >
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
        </IconButton>
      )}
      {ask && !isPublic && !isEditing && (
        <AskAboutThis subject={ask.subject} label={ask.label} variant="ghost" size="icon-sm" />
      )}
      {isEditing && (
        <IconButton tooltip="Remove widget" variant="ghost" size="icon-sm" onClick={onRemove}>
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </IconButton>
      )}
    </div>
  )
}
