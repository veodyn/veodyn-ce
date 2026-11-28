'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { redashApi } from '@/services/api-client'
import { USE_REAL_API } from '@/services/redash/config'

export interface OrgSettings {
  date_format?: string
  time_format?: string
  integer_format?: string
  float_format?: string
  [key: string]: unknown
}

export function useOrgSettings(opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['org-settings'],
    enabled: opts.enabled ?? true,
    queryFn: async () => {
      if (!USE_REAL_API) return {} as OrgSettings
      const res = await redashApi.get<{ settings: OrgSettings }>('settings/organization')
      return res.settings
    },
  })
}

export function useUpdateOrgSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (changes: OrgSettings) => {
      if (!USE_REAL_API) return changes
      const res = await redashApi.post<{ settings: OrgSettings }>(
        'settings/organization',
        changes
      )
      return res.settings
    },
    onSuccess: (settings) => {
      if (!USE_REAL_API) {
        qc.setQueryData(['org-settings'], (current: OrgSettings | undefined) => ({
          ...current,
          ...settings,
        }))
        return
      }
      qc.invalidateQueries({ queryKey: ['org-settings'] })
    },
  })
}
