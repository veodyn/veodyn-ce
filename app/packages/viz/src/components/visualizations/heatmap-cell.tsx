'use client'

import { memo, type KeyboardEvent } from 'react'
import { formatCompactNumber } from '../../lib/chart-format'
import { cn } from '../../lib/utils'

export interface HeatmapCellProps {
  x: string
  y: string
  xi: number
  yi: number
  value: number | undefined
  showValues: boolean
  backgroundColor: string
  color: string | undefined
  isRowActive: boolean
  isColActive: boolean
  isActiveCell: boolean
  isFocused: boolean
  tabIndex: 0 | -1
  description: string
  onActivate: (x: string, y: string) => void
  onDeactivate: (x: string, y: string) => void
  onFocusCell: (x: string, y: string) => void
  onBlurCell: (x: string, y: string) => void
  onNavigate: (e: KeyboardEvent<HTMLDivElement>, xi: number, yi: number) => void
  registerRef: (x: string, y: string, node: HTMLDivElement | null) => void
}

export const HeatmapCell = memo(function HeatmapCell({
  x,
  y,
  xi,
  yi,
  value,
  showValues,
  backgroundColor,
  color,
  isRowActive,
  isColActive,
  isActiveCell,
  isFocused,
  tabIndex,
  description,
  onActivate,
  onDeactivate,
  onFocusCell,
  onBlurCell,
  onNavigate,
  registerRef,
}: HeatmapCellProps) {
  return (
    <div
      data-veodyn-part="heatmap-cell"
      ref={(node) => registerRef(x, y, node)}
      role="gridcell"
      tabIndex={tabIndex}
      aria-label={description}
      className={cn(
        'relative aspect-square min-h-8 rounded-sm flex items-center justify-center text-[10px] font-medium tabular-nums outline-none forced-colors:focus-visible:outline forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2',
        (isRowActive || isColActive) && 'ring-1 ring-ring/60',
        (isActiveCell || isFocused) && 'ring-2 ring-ring z-10'
      )}
      style={{ backgroundColor, color }}
      onMouseEnter={() => onActivate(x, y)}
      onMouseLeave={() => onDeactivate(x, y)}
      onFocus={() => onFocusCell(x, y)}
      onBlur={() => onBlurCell(x, y)}
      onKeyDown={(e) => onNavigate(e, xi, yi)}
    >
      {value != null && showValues ? formatCompactNumber(value) : ''}
    </div>
  )
})
