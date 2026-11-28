'use client'

import { useEffect, useState } from 'react'
import { formatAgeProse } from '@veodyn/viz/lib/format-datetime'
import { cn } from '@/lib/utils'

const TIME_STYLE = 'font-mono text-xs tabular-nums text-muted-foreground'

interface TimeAgoProps {
  date: string | Date
  className?: string
}

function format(date: string | Date): string {
  if (!date) return 'Never'
  return formatAgeProse(date, Date.now())
}

export function TimeAgo({ date, className }: TimeAgoProps) {
  const [, setTick] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60000)
    return () => clearInterval(interval)
  }, [])

  return <span className={cn(TIME_STYLE, className)}>{format(date)}</span>
}
