import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Direction } from '@veodyn/viz/types/metric'

export const DELTA_CHIP_TESTID = 'stat-delta'

export function DeltaChip({
  delta,
  unit,
  direction = 'higher-is-better',
}: {
  delta: number
  unit?: string
  direction?: Direction
}) {
  const suffix = unit ? (unit === '%' ? '%' : ` ${unit}`) : ''

  if (delta === 0) {
    return (
      <span
        data-testid={DELTA_CHIP_TESTID}
        className="inline-flex items-center gap-0.5 font-mono text-xs tabular-nums text-muted-foreground"
      >
        <Minus className="size-3" />
        No change
      </span>
    )
  }

  const rose = delta > 0
  const isGood = direction === 'higher-is-better' ? rose : !rose

  const magnitude = Math.abs(delta)
  const formattedMagnitude =
    magnitude >= 0.01
      ? magnitude.toLocaleString(undefined, { maximumFractionDigits: 2 })
      : magnitude.toLocaleString(undefined, { maximumSignificantDigits: 2 })

  return (
    <span
      data-testid={DELTA_CHIP_TESTID}
      className={cn(
        'inline-flex items-center gap-0.5 font-mono text-xs tabular-nums',
        isGood ? 'text-status-fresh' : 'text-status-stale'
      )}
    >
      {rose ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {rose ? '+' : '-'}
      {formattedMagnitude}
      {suffix}
    </span>
  )
}
