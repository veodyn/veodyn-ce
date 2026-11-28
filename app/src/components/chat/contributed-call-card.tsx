'use client'

import { createElement, Suspense } from 'react'
import { chatToolCardFor } from '@/features/chat-tools'
import type { CallView } from '@/lib/chat/thread-calls'

export function ContributedCallCard({ call }: { call: CallView }) {
  const card = chatToolCardFor(call.tool)
  if (!card) return null
  return <Suspense fallback={null}>{createElement(card, { call })}</Suspense>
}
