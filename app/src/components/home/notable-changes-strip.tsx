'use client'

import Link from 'next/link'
import { useCatalog } from '@/hooks/use-catalog'
import { Slot } from '@/features/slots'
import { FreshnessBadge } from '@/components/catalog/freshness-badge'
import { computeFreshestStalest } from '@/lib/notable-changes'
import { MICRO_LABEL, MICRO_SUBLABEL } from '@/lib/section-heading'

const CARD_LINK_CLASS =
  'block rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50'
const SUB_HEADING_CLASS = `mb-2 ${MICRO_SUBLABEL}`

function CommunityNotableChanges() {
  const { data: datasets } = useCatalog()
  const { freshest, stalest } = computeFreshestStalest(datasets ?? [])

  if (!freshest) return null

  const showStalest = stalest !== null && stalest.id !== freshest.id

  return (
    <section className="mb-10">
      <h2 className={`mb-3 ${MICRO_LABEL}`}>
        Notable changes
      </h2>
      <div className="grid grid-cols-1 gap-6">
        <div>
          <h3 className={SUB_HEADING_CLASS}>Freshness</h3>
          <div className="flex flex-col gap-3">
            <Link
              href={`/data/dataset/${freshest.id}`}
              className={`${CARD_LINK_CLASS} flex items-center justify-between gap-2`}
            >
              <span className="text-sm">{freshest.name}</span>
              <FreshnessBadge freshness={freshest.freshness} />
            </Link>
            {showStalest && stalest && (
              <Link
                href={`/data/dataset/${stalest.id}`}
                className={`${CARD_LINK_CLASS} flex items-center justify-between gap-2`}
              >
                <span className="text-sm">{stalest.name}</span>
                <FreshnessBadge freshness={stalest.freshness} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export function NotableChangesStrip() {
  return (
    <Slot id="home.notableChanges" props={{}} fallback={<CommunityNotableChanges />} />
  )
}
