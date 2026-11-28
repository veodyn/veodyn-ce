'use client'

import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { getSequentialInk, getSequentialScale } from '../../lib/chart-colors'
import { useThemeTokenVersion } from '../../hooks/use-theme-token-version'
import { useVizEnvironment } from '../../lib/viz-environment'
import { cellKey } from './heatmap-cell-key'
import { useHeatmapTooltip } from './use-heatmap-tooltip'

export interface ActiveCell {
  x: string
  y: string
}

export interface RovingIndices {
  nextXi: number
  nextYi: number
}

export function nextRovingIndices(
  key: string,
  xi: number,
  yi: number,
  xLength: number,
  yLength: number
): RovingIndices | null {
  if (xLength === 0 || yLength === 0) return null
  if (key === 'ArrowRight') return { nextXi: Math.min(xi + 1, xLength - 1), nextYi: yi }
  if (key === 'ArrowLeft') return { nextXi: Math.max(xi - 1, 0), nextYi: yi }
  if (key === 'ArrowDown') return { nextXi: xi, nextYi: Math.min(yi + 1, yLength - 1) }
  if (key === 'ArrowUp') return { nextXi: xi, nextYi: Math.max(yi - 1, 0) }
  return null
}

export function useHeatmapGridInteraction(xCategories: string[], yCategories: string[], min: number, max: number) {
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null)
  const activeCellRef = useRef<ActiveCell | null>(null)
  const applyActiveCell = useCallback((next: ActiveCell | null) => {
    activeCellRef.current = next
    setActiveCell(next)
  }, [])
  const [focusedCell, setFocusedCell] = useState<ActiveCell | null>(null)
  const focusedCellRef = useRef<ActiveCell | null>(null)
  const applyFocusedCell = useCallback((next: ActiveCell | null) => {
    focusedCellRef.current = next
    setFocusedCell(next)
  }, [])
  const [rovingCell, setRovingCell] = useState<ActiveCell | null>(null)
  const cellRefs = useRef(new Map<string, HTMLDivElement>())
  const { tooltipPosition, positionTooltip, measureTooltip } = useHeatmapTooltip(activeCell, cellRefs)
  const { root } = useVizEnvironment()
  const themeVersion = useThemeTokenVersion(root)

  const colorFor = useMemo(
    () => getSequentialScale(min, max),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max, themeVersion]
  )
  const inkFor = useMemo(
    () => getSequentialInk(min, max, root),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max, root, themeVersion]
  )

  const handleActivate = useCallback(
    (x: string, y: string) => {
      applyActiveCell({ x, y })
      positionTooltip(x, y)
    },
    [applyActiveCell, positionTooltip]
  )
  const handleDeactivate = useCallback(
    (x: string, y: string) => {
      const node = cellRefs.current.get(cellKey(x, y))
      if (node && document.activeElement === node) return
      const active = activeCellRef.current
      if (!active || active.x !== x || active.y !== y) return
      const focused = focusedCellRef.current
      applyActiveCell(focused)
      if (focused) positionTooltip(focused.x, focused.y)
    },
    [applyActiveCell, positionTooltip]
  )
  const handleFocusCell = useCallback(
    (x: string, y: string) => {
      applyFocusedCell({ x, y })
      setRovingCell({ x, y })
      applyActiveCell({ x, y })
      positionTooltip(x, y)
    },
    [applyActiveCell, applyFocusedCell, positionTooltip]
  )
  const handleBlurCell = useCallback(
    (x: string, y: string) => {
      const focused = focusedCellRef.current
      if (focused && focused.x === x && focused.y === y) applyFocusedCell(null)
      const active = activeCellRef.current
      if (active && active.x === x && active.y === y) applyActiveCell(null)
    },
    [applyActiveCell, applyFocusedCell]
  )
  const registerRef = useCallback((x: string, y: string, node: HTMLDivElement | null) => {
    const key = cellKey(x, y)
    if (node) cellRefs.current.set(key, node)
    else cellRefs.current.delete(key)
  }, [])
  const focusCellAt = useCallback(
    (x: string, y: string) => {
      const node = cellRefs.current.get(cellKey(x, y))
      if (!node) return
      node.focus({ preventScroll: true })
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      positionTooltip(x, y)
    },
    [positionTooltip]
  )
  const handleNavigate = useCallback(
    (e: KeyboardEvent<HTMLDivElement>, xi: number, yi: number) => {
      const next = nextRovingIndices(e.key, xi, yi, xCategories.length, yCategories.length)
      if (!next) return
      e.preventDefault()
      focusCellAt(xCategories[next.nextXi], yCategories[next.nextYi])
    },
    [xCategories, yCategories, focusCellAt]
  )

  const effectiveRoving =
    rovingCell && xCategories.includes(rovingCell.x) && yCategories.includes(rovingCell.y)
      ? rovingCell
      : { x: xCategories[0], y: yCategories[0] }

  return {
    activeCell,
    focusedCell,
    tooltipPosition,
    measureTooltip,
    colorFor,
    inkFor,
    effectiveRoving,
    registerRef,
    handleActivate,
    handleDeactivate,
    handleFocusCell,
    handleBlurCell,
    handleNavigate,
  }
}
