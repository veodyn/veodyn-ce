import Link from 'next/link'
import { PencilLine } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { TagsControl } from '@/components/shared/tags-control'
import { visibleTags } from '@/lib/tags'
import { FreshnessBadge } from './freshness-badge'
import type { Dataset } from '@/types/catalog'

export function DatasetCard({ dataset }: { dataset: Dataset }) {
  const tags = visibleTags(dataset.tags)
  const isContributed = dataset.origin === 'contributed'

  return (
    <Card className="relative transition-colors hover:ring-primary/50">
      <CardHeader>
        <h3 className="font-display font-medium">
          <Link href={`/data/dataset/${dataset.id}`} className="after:absolute after:inset-0">
            {dataset.name}
          </Link>
        </h3>
        {dataset.domain ? (
          <span className="font-display text-xs text-muted-foreground">{dataset.domain}</span>
        ) : (
          <span aria-hidden="true" className="font-display text-xs">
            &nbsp;
          </span>
        )}
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-2">
        {dataset.origin === 'capture' && <FreshnessBadge freshness={dataset.freshness} />}
        {isContributed && (
          <Badge variant="outline">
            <PencilLine />
            <span className="text-foreground">Managed</span>
          </Badge>
        )}
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {dataset.rowCount.toLocaleString()} rows
        </span>
      </CardContent>
      {tags.length > 0 && (
        <CardFooter>
          <TagsControl tags={dataset.tags} className="relative" />
        </CardFooter>
      )}
    </Card>
  )
}
