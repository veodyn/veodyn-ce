'use client'

import type { NewQueryProposal } from '@/types/proposal-kit'

interface WrittenQueryDisclosureProps {
  newQuery: NewQueryProposal
  label?: string
}

export function WrittenQueryDisclosure({ newQuery, label }: WrittenQueryDisclosureProps) {
  return (
    <details className="group mt-0.5">
      <summary
        aria-label={label == null ? undefined : `Show SQL for ${label}`}
        className="cursor-pointer truncate text-xs text-muted-foreground hover:text-foreground"
      >
        {newQuery.datasetTable} · show SQL
      </summary>
      <pre className="mt-1 overflow-x-auto rounded bg-muted/50 p-2 text-xs whitespace-pre-wrap">
        {newQuery.sql}
      </pre>
    </details>
  )
}
