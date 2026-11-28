'use client'

import { Badge } from '@/components/ui/badge'

export const DRAFT_BADGE_EXPLANATION =
  'Not shared with the team yet, so it is listed only for you. That is a listing rule and not a permission: anyone who can reach its data source can still open this query by link.'

export function QueryDraftBadge() {
  return (
    <Badge variant="outline" title={DRAFT_BADGE_EXPLANATION}>
      <span>Draft</span>
      <span className="sr-only">. {DRAFT_BADGE_EXPLANATION}</span>
    </Badge>
  )
}
