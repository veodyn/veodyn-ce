'use client'

import { useUpdateQuery } from '@/hooks/use-queries'
import { useTagVocabulary } from '@/hooks/use-tag-vocabulary'
import { useOptimisticTags } from '@/hooks/use-optimistic-tags'
import { useConfig } from '@/components/config/config-provider'
import { AskAboutThis } from '@/components/chat/ask-about-this'
import { EditInPlace } from '@/components/shared/edit-in-place'
import { TagsControl } from '@/components/shared/tags-control'
import { FavoritesControl } from '@/components/shared/favorites-control'
import { useAuthStore } from '@/stores/auth-store'
import { QuerySourceMenu } from './query-source-menu'
import { QueryDraftBadge } from './query-draft-badge'
import { ScheduleIndicator } from './schedule-indicator'
import { formatQuerySchedule } from '@/lib/format-schedule'
import type { MockQuery } from '@/lib/mock-data'
import { SECTION_HEADING } from '@/lib/section-heading'

interface QueryEditorHeaderProps {
  existingQuery: MockQuery | null | undefined
  isDirty: boolean
  queryId?: number
  onOpenSchedule: () => void
  onOpenApiKey: () => void
  onOpenAddToDashboard: () => void
  onOpenPermissions: () => void
}

export function QueryEditorHeader({
  existingQuery,
  isDirty,
  queryId,
  onOpenSchedule,
  onOpenApiKey,
  onOpenAddToDashboard,
  onOpenPermissions,
}: QueryEditorHeaderProps) {
  const updateQuery = useUpdateQuery()
  const draftsEnabled = useConfig().features.query_drafts
  const currentUser = useAuthStore((s) => s.currentUser)
  const tagSuggestions = useTagVocabulary().data
  const saveTags = useOptimisticTags(['query', queryId], (tags, options) => {
    if (queryId) updateQuery.mutate({ id: queryId, tags }, options)
  })

  const canEdit = Boolean((existingQuery?.can_edit || currentUser?.isAdmin) && queryId)

  return (
    <div className="flex items-center justify-between px-4 py-2 border-b bg-card">
      <div className="flex items-center gap-3">
        <h1 className="font-display text-lg font-medium m-0">
          <EditInPlace
            value={existingQuery?.name ?? 'New Query'}
            onSave={(name) => {
              if (queryId) updateQuery.mutate({ id: queryId, name })
            }}
            className={SECTION_HEADING}
          />
        </h1>
        {draftsEnabled && existingQuery?.is_draft && <QueryDraftBadge />}
        {existingQuery && queryId && (
          <FavoritesControl
            type="queries"
            id={queryId}
            isFavorite={existingQuery.is_favorite ?? false}
          />
        )}
        {isDirty && <span className="text-sm text-destructive">*</span>}
        {existingQuery?.tags && (
          <TagsControl
            tags={existingQuery.tags}
            editable={canEdit}
            onChange={saveTags}
            suggestions={tagSuggestions}
          />
        )}
      </div>
      <div className="flex items-center gap-2">
        {existingQuery && queryId && (
          <ScheduleIndicator
            summary={formatQuerySchedule(existingQuery.schedule)}
            onOpen={canEdit ? onOpenSchedule : null}
          />
        )}
        {existingQuery && queryId && (
          <AskAboutThis
            subject={{ kind: 'query', queryId }}
            label={existingQuery.name}
            isDirty={isDirty}
          />
        )}
        {existingQuery && (
          <QuerySourceMenu
            query={existingQuery}
            onOpenSchedule={onOpenSchedule}
            onOpenApiKey={onOpenApiKey}
            onOpenAddToDashboard={onOpenAddToDashboard}
            onOpenPermissions={onOpenPermissions}
          />
        )}
      </div>
    </div>
  )
}
