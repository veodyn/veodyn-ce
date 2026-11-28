'use client'

import { Badge } from '@/components/ui/badge'
import { TimeAgo } from '@/components/shared/time-ago'
import { useCaptures } from '@/hooks/use-captures'
import { useNow } from '@/hooks/use-now'
import { resolveDatasetStatus } from '@/lib/dataset-freshness'
import { CAPTURE_STATUS_META } from '@/lib/capture-status'
import type { DatasetFreshness } from '@/types/catalog'

export function FreshnessBadge({ freshness }: { freshness: DatasetFreshness }) {
  const { data: captures } = useCaptures()
  const clock = useNow()
  const status = clock === 0 ? freshness.status : resolveDatasetStatus(freshness, captures, clock)
  const { label, Icon, badge } = CAPTURE_STATUS_META[status]

  return (
    <Badge variant="outline" className={badge}>
      <Icon />
      <span className="text-foreground">{label}</span>
      <TimeAgo
        date={freshness.lastUpdatedAt}
        className="font-mono text-xs tabular-nums text-muted-foreground"
      />
    </Badge>
  )
}
