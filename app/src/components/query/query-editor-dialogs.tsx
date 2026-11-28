'use client'

import { ScheduleDialog } from './schedule-dialog'
import { ApiKeyDialog } from './api-key-dialog'
import { AddToDashboardDialog } from './add-to-dashboard-dialog'
import { PermissionsEditorDialog } from './permissions-editor-dialog'
import type { MockQuery } from '@/lib/mock-data'

export type QueryEditorDialog =
  | 'schedule'
  | 'apiKey'
  | 'addToDashboard'
  | 'permissions'

type QuerySchedule = {
  interval: number | null
  time: string | null
  day_of_week: string | null
  until: string | null
} | null

interface QueryEditorDialogsProps {
  query: MockQuery
  open: QueryEditorDialog | null
  onClose: () => void
  onSaveSchedule: (schedule: QuerySchedule) => void
}

export function QueryEditorDialogs({
  query,
  open,
  onClose,
  onSaveSchedule,
}: QueryEditorDialogsProps) {
  return (
    <>
      <ScheduleDialog
        key={JSON.stringify(query.schedule)}
        open={open === 'schedule'}
        onClose={onClose}
        schedule={query.schedule as QuerySchedule}
        onSave={onSaveSchedule}
      />
      <ApiKeyDialog
        open={open === 'apiKey'}
        onClose={onClose}
        queryId={query.id}
        apiKey={query.api_key}
      />
      <AddToDashboardDialog
        open={open === 'addToDashboard'}
        onClose={onClose}
        queryId={query.id}
        visualizations={query.visualizations}
      />
      <PermissionsEditorDialog
        open={open === 'permissions'}
        onClose={onClose}
        objectId={query.id}
        authorId={query.user.id}
      />
    </>
  )
}
