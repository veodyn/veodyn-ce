'use client'

import type { ReactNode } from 'react'

interface SingleValueProps {
  value: ReactNode
  label?: ReactNode
  trend?: ReactNode
}

export function SingleValue({ value, label, trend }: SingleValueProps) {
  return (
    <div data-veodyn-part="counter" className="flex aspect-[4/1] h-full w-full flex-col items-center justify-center overflow-hidden p-3 text-center [container-type:size]">
      <div data-veodyn-part="counter-value" className="text-[clamp(1.5rem,min(9cqw,30cqh),3.5rem)] font-bold leading-tight text-foreground tabular-nums">
        {value}
      </div>
      {trend && <div data-veodyn-part="counter-trend" className="text-lg mt-2 [@container_(max-height:7rem)]:hidden">{trend}</div>}
      {label && (
        <div data-veodyn-part="counter-label" className="text-sm text-muted-foreground mt-2 [@container_(max-height:4.5rem)]:hidden">
          {label}
        </div>
      )}
    </div>
  )
}
