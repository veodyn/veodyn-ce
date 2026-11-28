'use client'

import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { useCatalog } from '@/hooks/use-catalog'
import { useCaptures } from '@/hooks/use-captures'
import { useQuerySqlById } from '@/hooks/use-query-sql'
import { datasetForQueryId, resolveDatasetStatus } from '@/lib/dataset-freshness'
import { CAPTURE_STATUS_META } from '@/lib/capture-status'
import { formatRelativeTime } from '@veodyn/viz/lib/chart-format'

export function WidgetRunAge({ retrievedAt, now }: { retrievedAt: string | undefined; now: number | null }) {
  if (now == null) return null
  return (
    <span className="mr-1 font-mono text-xs tabular-nums text-muted-foreground">
      {formatRelativeTime(retrievedAt, now)}
    </span>
  )
}

export function WidgetFreshness({
  queryId,
  retrievedAt,
  now,
}: {
  queryId: number
  retrievedAt: string | undefined
  now: number | null
}) {
  const { data: datasets } = useCatalog()
  const { data: captures } = useCaptures()
  const sqlByQueryId = useQuerySqlById()

  if (now == null) return null

  const ran = formatRelativeTime(retrievedAt, now)
  const dataset = datasetForQueryId(queryId, datasets, sqlByQueryId)
  const status = dataset ? resolveDatasetStatus(dataset.freshness, captures, now) : null

  if (!status) return <WidgetRunAge retrievedAt={retrievedAt} now={now} />

  const { label, Icon, text } = CAPTURE_STATUS_META[status]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className={`mr-1 inline-flex items-center gap-1 font-mono text-xs tabular-nums ${text}`} />
        }
      >
        <Icon className="h-3 w-3" />
        {ran}
      </TooltipTrigger>
      <TooltipContent>
        Underlying data: {label}. Last run {ran}.
      </TooltipContent>
    </Tooltip>
  )
}
