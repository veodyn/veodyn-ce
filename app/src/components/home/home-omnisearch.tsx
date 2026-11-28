'use client'

import { useRouter } from 'next/navigation'
import { OmnisearchInput } from '@/components/home/omnisearch-input'

export function HomeOmnisearch() {
  const router = useRouter()
  return (
    <OmnisearchInput
      onSubmit={(query) => {
        const trimmed = query.trim()
        if (!trimmed) return
        router.push(`/search?q=${encodeURIComponent(trimmed)}`)
      }}
    />
  )
}
