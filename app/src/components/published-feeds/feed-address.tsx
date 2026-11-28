'use client'

import { useSyncExternalStore } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { InputWithCopy } from '@/components/shared/input-with-copy'
import { Slot } from '@/features/slots'
import { SUBSECTION_HEADING } from '@/lib/section-heading'
import type { PublishedFeed } from '@/types/published-feed'

const PLACEHOLDER_ORIGIN = 'https://your-instance.example'

export function feedPath(slug: string): string {
  return `/api/public/feeds/${encodeURIComponent(slug)}`
}

const subscribe = () => () => {}
const readOrigin = () => window.location.origin
const serverOrigin = () => PLACEHOLDER_ORIGIN

export function FeedAddress({ feed }: { feed: PublishedFeed }) {
  const origin = useSyncExternalStore(subscribe, readOrigin, serverOrigin)

  return (
    <Card>
      <CardContent className="space-y-2">
        <h2 className={SUBSECTION_HEADING}>Address</h2>
        {feed.visibility === 'public' ? (
          <>
            <InputWithCopy label="Feed address" value={`${origin}${feedPath(feed.slug)}`} />
            <p className="text-sm text-muted-foreground">
              Anyone can read the feed here, with no credential. It answers once an attempt has
              published, and where a publisher is deployed.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              This feed is private, so it has no public address. Reaching a private feed takes an
              issued token, and issuing them ships with the enterprise pack. The panel below
              appears once that pack is installed.
            </p>
            <Slot id="publishedFeed.tokenPanel" props={{ slug: feed.slug }} fallback={null} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
