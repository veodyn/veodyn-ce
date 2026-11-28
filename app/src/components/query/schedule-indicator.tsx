'use client'

import { CalendarPlus, CircleSlash, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { INLINE_TEXT_CONTROL } from '@/lib/inline-text-control'
import { cn } from '@/lib/utils'
import type { ScheduleSummary } from '@/lib/format-schedule'

const ICONS = {
  set: Clock,
  ended: CircleSlash,
  unset: CalendarPlus,
} as const

export function ScheduleIndicator({
  summary,
  onOpen,
}: {
  summary: ScheduleSummary
  onOpen: (() => void) | null
}) {
  const Icon = ICONS[summary.state]

  if (summary.state === 'unset' && !onOpen) return null

  const content = (
    <>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {summary.text}
    </>
  )

  if (!onOpen) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        {content}
      </span>
    )
  }

  return (
    <Button type="button" variant="ghost" onClick={onOpen} className={cn(INLINE_TEXT_CONTROL, 'gap-1.5')}>
      {content}
    </Button>
  )
}
