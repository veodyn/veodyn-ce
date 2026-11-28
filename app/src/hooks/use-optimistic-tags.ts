'use client'

import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useToast } from '@/components/shared/toast-provider'

export function useOptimisticTags(
  queryKey: QueryKey,
  write: (tags: string[], options: { onError: () => void }) => void
): (tags: string[]) => void {
  const qc = useQueryClient()
  const toast = useToast()

  return (tags: string[]) => {
    const previous = qc.getQueryData<Record<string, unknown>>(queryKey)
    if (previous) qc.setQueryData(queryKey, { ...previous, tags })
    write(tags, {
      onError: () => {
        if (previous) qc.setQueryData(queryKey, previous)
        qc.invalidateQueries({ queryKey })
        toast.error('Could not save those tags.')
      },
    })
  }
}
