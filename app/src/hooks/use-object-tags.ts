'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/shared/toast-provider'
import { isBackendUnconfigured } from '@/lib/backend-fallback'
import { isAppError } from '@/lib/errorIds'
import * as tagsService from '@/services/tags/client'
import { TagErrorCause, tagErrorCause, type TaggableObjectType } from '@/services/tags/client'

interface Tagged {
  tags: string[]
}

const DETAIL_KEY: Record<TaggableObjectType, (id: string) => readonly unknown[]> = {
  kpi: (id) => ['kpi', id],
  report: (id) => ['report', id],
  dataset: (id) => ['catalog', id],
  message: (id) => ['message', id],
}

const LIST_KEY: Record<TaggableObjectType, readonly unknown[]> = {
  kpi: ['kpis'],
  report: ['reports'],
  dataset: ['catalog'],
  message: ['messages'],
}

const RESERVED_PREFIX_MESSAGE =
  'Tags starting with "domain:" are managed by the domain pages and cannot be set here.'

const TAG_TOO_LONG_MESSAGE = 'A tag can be at most 100 characters, so that one was not saved.'

const TOO_MANY_TAGS_MESSAGE =
  'An object can carry at most 50 tags. Remove one before adding another.'

const REPORT_LOCKED_MESSAGE =
  'Editing is locked while this report is in review, so its tags were not saved.'

const MESSAGE_LOCKED_MESSAGE =
  'Editing is locked while this message is in review, so its tags were not saved.'

function writeFailureMessage(objectType: TaggableObjectType, error: unknown): string {
  const cause = tagErrorCause(error)
  if (cause === TagErrorCause.RESERVED_PREFIX) return RESERVED_PREFIX_MESSAGE
  if (cause === TagErrorCause.TAG_TOO_LONG) return TAG_TOO_LONG_MESSAGE
  if (cause === TagErrorCause.TOO_MANY_TAGS) return TOO_MANY_TAGS_MESSAGE
  if (cause === TagErrorCause.REPORT_EDIT_LOCKED) return REPORT_LOCKED_MESSAGE
  if (cause === TagErrorCause.MESSAGE_EDIT_LOCKED) return MESSAGE_LOCKED_MESSAGE

  const status = isAppError(error) ? error.context.status : undefined
  if (status === 409) {
    return objectType === 'report'
      ? REPORT_LOCKED_MESSAGE
      : 'Something else changed these tags first. Reload the page and try again.'
  }
  if (status === 403) return 'You do not have permission to change these tags.'
  if (status === 404) return 'This object no longer exists, so its tags were not saved.'
  if (status === 503) return 'Tagging is not configured on this server.'
  return 'Could not save those tags.'
}

export function useTagBackendAvailable(): boolean {
  const { data } = useQuery({
    queryKey: ['tag-backend-available'],
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      try {
        await tagsService.fetchTagVocabulary({ signal })
        return true
      } catch (error) {
        return !isBackendUnconfigured(error)
      }
    },
  })
  return data === true
}

export function useObjectTags(objectType: TaggableObjectType, objectId: string) {
  const qc = useQueryClient()
  const toast = useToast()
  const detailKey = DETAIL_KEY[objectType](objectId)

  const mutation = useMutation({
    mutationFn: (tags: string[]) => tagsService.putObjectTags(objectType, objectId, tags),

    onMutate: async (tags: string[]) => {
      await qc.cancelQueries({ queryKey: detailKey })
      const previous = qc.getQueryData<Tagged>(detailKey)
      if (previous) qc.setQueryData(detailKey, { ...previous, tags })
      return { previous }
    },

    onSuccess: (stored) => {
      const current = qc.getQueryData<Tagged>(detailKey)
      if (current) qc.setQueryData(detailKey, { ...current, tags: stored })
      qc.invalidateQueries({ queryKey: detailKey })
      qc.invalidateQueries({ queryKey: LIST_KEY[objectType], exact: true })
    },

    onError: (error, _tags, context) => {
      if (context?.previous) qc.setQueryData(detailKey, context.previous)
      qc.invalidateQueries({ queryKey: detailKey })
      toast.error(writeFailureMessage(objectType, error))
    },
  })

  const saveTags = (tags: string[]) => {
    mutation.mutate(tags)
  }

  return { saveTags, isSaving: mutation.isPending }
}
