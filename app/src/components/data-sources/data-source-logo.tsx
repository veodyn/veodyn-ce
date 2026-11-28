'use client'

import { useState } from 'react'
import { Database } from 'lucide-react'

export function DataSourceLogo({
  type,
  className,
  fallbackClassName,
}: {
  type: string
  className?: string
  fallbackClassName?: string
}) {
  const [failed, setFailed] = useState(false)

  if (failed || !type) {
    return <Database className={fallbackClassName ?? className} />
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/db-logos/${encodeURIComponent(type)}.png`}
      alt={type}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}
