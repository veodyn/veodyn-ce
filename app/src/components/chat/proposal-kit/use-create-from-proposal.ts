'use client'

import { useState } from 'react'

export type ProposalCommit = () => Promise<string | null>

export interface ProposalCommitHandle {
  busy: boolean
  error: unknown
  start: (commit: ProposalCommit) => void
}

export function useCreateFromProposal(args: {
  onCreated: (href: string | null) => void
  onBusyChange: (busy: boolean) => void
}): ProposalCommitHandle {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  function start(commit: ProposalCommit) {
    if (busy) return
    setBusy(true)
    setError(null)
    args.onBusyChange(true)
    commit().then(
      (href) => {
        setBusy(false)
        args.onBusyChange(false)
        args.onCreated(href)
      },
      (cause: unknown) => {
        setBusy(false)
        args.onBusyChange(false)
        setError(cause)
      }
    )
  }

  return { busy, error, start }
}
