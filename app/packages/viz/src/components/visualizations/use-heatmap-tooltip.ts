'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { cellKey } from './heatmap-cell-key'

export interface TooltipPosition {
  top: number
  left: number
  placement: 'above' | 'below'
}

export interface TooltipAnchor {
  top: number
  bottom: number
  left: number
  width: number
}

const TOOLTIP_GAP = 8
export const TOOLTIP_HALF_WIDTH = 100
const TOOLTIP_ASSUMED_HEIGHT = 38
const ANCHOR_EPSILON = 0.5
const ANCHOR_REBASE_LIMIT = 4

export function computeTooltipPosition(
  anchor: TooltipAnchor,
  height: number,
  viewportWidth: number,
  viewportHeight: number
): TooltipPosition {
  const roomAbove = anchor.top - TOOLTIP_GAP
  const roomBelow = viewportHeight - anchor.bottom - TOOLTIP_GAP
  const placement: TooltipPosition['placement'] =
    roomAbove >= height ? 'above'
    : roomBelow >= height ? 'below'
    : roomAbove > roomBelow ? 'above'
    : 'below'
  const top = placement === 'above' ? anchor.top - TOOLTIP_GAP : anchor.bottom + TOOLTIP_GAP
  const rawLeft = anchor.left + anchor.width / 2
  const left = Math.min(Math.max(rawLeft, TOOLTIP_HALF_WIDTH), viewportWidth - TOOLTIP_HALF_WIDTH)
  return { top, left, placement }
}

function samePosition(a: TooltipPosition, b: TooltipPosition): boolean {
  return a.placement === b.placement && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5
}

function anchorOf(node: HTMLDivElement): TooltipAnchor {
  const rect = node.getBoundingClientRect()
  return { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width }
}

export function useHeatmapTooltip(
  activeCell: { x: string; y: string } | null,
  cellRefs: RefObject<Map<string, HTMLDivElement>>
) {
  const [tooltipPosition, setTooltipPosition] = useState<TooltipPosition | null>(null)
  const anchorRef = useRef<TooltipAnchor | null>(null)
  const heightRef = useRef(TOOLTIP_ASSUMED_HEIGHT)

  const positionTooltip = useCallback(
    (x: string, y: string) => {
      const node = cellRefs.current.get(cellKey(x, y))
      if (!node) {
        anchorRef.current = null
        setTooltipPosition(null)
        return
      }
      const anchor = anchorOf(node)
      anchorRef.current = anchor
      setTooltipPosition(computeTooltipPosition(anchor, heightRef.current, window.innerWidth, window.innerHeight))
    },
    [cellRefs]
  )

  const measureTooltip = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return
      const height = node.getBoundingClientRect().height
      if (height > 0) heightRef.current = height
      const anchor = anchorRef.current
      const cellNode = activeCell ? cellRefs.current.get(cellKey(activeCell.x, activeCell.y)) : null
      if (!anchor || !cellNode) return
      const current = anchorOf(cellNode)
      const drift = Math.max(Math.abs(current.top - anchor.top), Math.abs(current.left - anchor.left))
      if (drift > ANCHOR_REBASE_LIMIT) {
        setTooltipPosition(null)
        return
      }
      anchorRef.current = current
      const placed = computeTooltipPosition(current, heightRef.current, window.innerWidth, window.innerHeight)
      setTooltipPosition((prev) => (prev == null || samePosition(prev, placed) ? prev : placed))
    },
    [activeCell, cellRefs]
  )

  useEffect(() => {
    if (!activeCell) return
    const closeTooltip = () => setTooltipPosition(null)
    const closeIfAnchorMoved = () => {
      const anchor = anchorRef.current
      const node = cellRefs.current.get(cellKey(activeCell.x, activeCell.y))
      if (!anchor || !node) {
        closeTooltip()
        return
      }
      const rect = node.getBoundingClientRect()
      const moved =
        Math.abs(rect.top - anchor.top) >= ANCHOR_EPSILON || Math.abs(rect.left - anchor.left) >= ANCHOR_EPSILON
      if (moved) closeTooltip()
    }
    window.addEventListener('scroll', closeIfAnchorMoved, true)
    window.addEventListener('resize', closeTooltip)
    return () => {
      window.removeEventListener('scroll', closeIfAnchorMoved, true)
      window.removeEventListener('resize', closeTooltip)
    }
  }, [activeCell, cellRefs])

  return { tooltipPosition, positionTooltip, measureTooltip }
}
