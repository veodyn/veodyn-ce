import { CircleCheck, CircleMinus, CircleOff, CircleSlash, CircleHelp } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PublishAttempt } from '@/types/published-feed'

const META = {
  serving: { label: 'Serving', Icon: CircleCheck, text: 'text-status-fresh' },
  notServing: { label: 'Not serving', Icon: CircleMinus, text: 'text-muted-foreground' },
  blocked: { label: 'Blocked', Icon: CircleSlash, text: 'text-destructive' },
  failed: { label: 'Failed', Icon: CircleOff, text: 'text-destructive' },
  never: { label: 'Never published', Icon: CircleHelp, text: 'text-muted-foreground' },
} as const

export type ServingState = keyof typeof META

export function servingState(attempt: PublishAttempt | undefined): ServingState {
  if (!attempt) return 'never'
  if (attempt.isCurrent) return 'serving'
  if (attempt.decision === 'blocked') return 'blocked'
  if (attempt.decision === 'published') return 'notServing'
  return 'failed'
}

export function ServingStatus({ attempt }: { attempt: PublishAttempt | undefined }) {
  const { label, Icon, text } = META[servingState(attempt)]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', text)}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </span>
  )
}
