'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useReducedMotion } from '@/hooks/use-reduced-motion'
import { DeltaChip } from './delta-chip'
import { MICRO_SUBLABEL } from '@/lib/section-heading'
import type { Direction } from '@veodyn/viz/types/metric'

export interface StatNumberProps {
  value: number
  label?: string
  unit?: string
  delta?: number
  deltaUnit?: string
  direction?: Direction
  target?: number
  refreshKey?: unknown
  className?: string
  valueClassName?: string
}

const COUNT_UP_DURATION_MS = 360

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function easeOutStandard(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

export function StatNumber({
  value,
  label,
  unit,
  delta,
  deltaUnit,
  direction,
  target,
  refreshKey,
  className,
  valueClassName,
}: StatNumberProps) {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState(() => (reduced ? value : 0))
  const displayRef = useRef(display)
  const rafRef = useRef<number | null>(null)
  const animatedOnceRef = useRef(false)

  const shown = reduced ? value : display

  useEffect(() => {
    if (reduced) {
      displayRef.current = value
      return
    }

    const from = animatedOnceRef.current ? displayRef.current : 0
    animatedOnceRef.current = true
    const to = value
    if (from === to) return

    const start = performance.now()

    const step = (now: number) => {
      const t = clamp((now - start) / COUNT_UP_DURATION_MS, 0, 1)
      const next = t < 1 ? from + (to - from) * easeOutStandard(t) : to
      displayRef.current = next
      setDisplay(next)

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step)
      } else {
        rafRef.current = null
      }
    }

    rafRef.current = requestAnimationFrame(step)

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [value, reduced])

  const [prevRefreshKey, setPrevRefreshKey] = useState(refreshKey)
  const [pulseTick, setPulseTick] = useState(0)

  if (refreshKey !== prevRefreshKey) {
    setPrevRefreshKey(refreshKey)
    if (!reduced) {
      setPulseTick((n) => n + 1)
    }
  }

  const formattedValue =
    shown === value
      ? value.toLocaleString()
      : shown.toLocaleString(undefined, { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 })

  const suffix = unit ? (unit === '%' ? '%' : ` ${unit}`) : ''
  const resolvedValueClassName = valueClassName ?? 'text-3xl'
  const shouldPulse = pulseTick > 0 && !reduced
  const fillPercent =
    target !== undefined ? (target > 0 ? clamp((value / target) * 100, 0, 100) : 0) : undefined

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && (
        <span className={MICRO_SUBLABEL}>{label}</span>
      )}
      <div
        key={pulseTick}
        className={cn(
          'flex items-baseline gap-2',
          shouldPulse && 'animate-[veodyn-pulse_var(--motion-duration-slow)_ease-out]'
        )}
      >
        <span className={cn('font-mono tabular-nums', resolvedValueClassName)}>
          {formattedValue}
          {suffix}
        </span>
        {delta !== undefined && (
          <DeltaChip delta={delta} unit={deltaUnit ?? unit} direction={direction} />
        )}
      </div>
      {fillPercent !== undefined && (
        <div className="h-1 rounded-full bg-muted">
          <div
            data-testid="stat-fillbar"
            className={cn(
              'h-full rounded-full bg-primary',
              !reduced && 'transition-[width] duration-(--motion-duration-base) ease-(--motion-ease-standard)'
            )}
            style={{ width: `${fillPercent}%` }}
          />
        </div>
      )}
    </div>
  )
}
