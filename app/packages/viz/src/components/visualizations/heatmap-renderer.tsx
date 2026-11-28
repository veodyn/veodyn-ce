'use client'

import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { cn } from '../../lib/utils'
import { useVizEnvironment } from '../../lib/viz-environment'
import { cellKey } from './heatmap-cell-key'
import { buildHeatmapModel, describeHeatmapCell, shouldShowValues } from './heatmap-model'
import { HeatmapLegend } from './heatmap-legend'
import { HeatmapCell } from './heatmap-cell'
import {
  AXIS_TITLE_VIEWPORT_BOUND,
  GRID_HOST_BOUND,
  GRID_MIN_HEIGHT,
  GRID_VIEWPORT_BOUND,
  heatmapGridColumns,
  ROW_HEADER_CELL,
  ROW_HEADER_LABEL,
  STICKY_COLUMN_HEADER,
  STICKY_CORNER,
  STICKY_ROW_HEADER,
} from './heatmap-grid-chrome'
import { useHeatmapGridInteraction } from './use-heatmap-grid-interaction'
import { TOOLTIP_HALF_WIDTH } from './use-heatmap-tooltip'

interface HeatmapRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

const EMPTY_CATEGORIES: string[] = []
const EMPTY_CELLS = new Map<string, number>()


export function HeatmapRenderer({ visualization, data }: HeatmapRendererProps) {
  const options = useMemo(() => (visualization.options ?? {}) as RedashHeatmapOptions, [visualization.options])
  const model = useMemo(() => buildHeatmapModel(options, data), [options, data])

  const xCategories = useMemo(() => model?.xCategories ?? EMPTY_CATEGORIES, [model])
  const yCategories = useMemo(() => model?.yCategories ?? EMPTY_CATEGORIES, [model])
  const cells = model?.cells ?? EMPTY_CELLS
  const min = model?.min ?? 0
  const max = model?.max ?? 1

  const {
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
  } = useHeatmapGridInteraction(xCategories, yCategories, min, max)
  const { portalContainer } = useVizEnvironment()

  if (!model) {
    return <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">Heatmap requires x, y, and value columns.</div>
  }

  const { cellCount, valueLabel, xLabel, yLabel } = model
  const showValues = shouldShowValues(options.showValues, cellCount)

  const activeDescription = activeCell
    ? describeHeatmapCell(activeCell.x, activeCell.y, cells.get(cellKey(activeCell.x, activeCell.y)))
    : null

  return (
    <div data-veodyn-part="heatmap" className="flex h-full min-h-0 flex-col p-4">
      <div className="flex min-h-0 min-w-0 flex-1 gap-2">
        <div className="flex min-h-0 shrink-0 items-center overflow-hidden">
          <span
            className={cn(
              AXIS_TITLE_VIEWPORT_BOUND,
              '[writing-mode:vertical-rl] rotate-180 truncate text-xs text-muted-foreground'
            )}
            title={yLabel}
          >
            {yLabel}
          </span>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0 truncate pb-1 text-center text-xs text-muted-foreground" title={xLabel}>
            {xLabel}
          </div>
          <div className={cn(GRID_HOST_BOUND, GRID_MIN_HEIGHT, GRID_VIEWPORT_BOUND, 'overflow-auto')}>
            <div
              role="grid"
              aria-label={`${valueLabel} heatmap, ${xLabel} by ${yLabel}`}
              className="grid gap-0.5"
              style={{ gridTemplateColumns: heatmapGridColumns(xCategories.length) }}
            >
              <div role="row" className="contents">
                <div role="columnheader" className={STICKY_CORNER} />
                {xCategories.map((x) => (
                  <div
                    key={x}
                    role="columnheader"
                    className={cn(
                      STICKY_COLUMN_HEADER,
                      'text-xs text-center px-1 py-1 truncate',
                      activeCell?.x === x ? 'text-foreground font-semibold' : 'text-muted-foreground'
                    )}
                    title={x}
                  >
                    {x}
                  </div>
                ))}
              </div>
              {yCategories.map((y, yi) => (
                <div key={y} role="row" className="contents">
                  <div
                    role="rowheader"
                    className={cn(
                      STICKY_ROW_HEADER,
                      ROW_HEADER_CELL,
                      activeCell?.y === y ? 'text-foreground font-semibold' : 'text-muted-foreground'
                    )}
                    title={y}
                  >
                    <span className={ROW_HEADER_LABEL}>{y}</span>
                  </div>
                  {xCategories.map((x, xi) => {
                    const value = cells.get(cellKey(x, y))
                    const isRowActive = activeCell?.y === y
                    const isColActive = activeCell?.x === x
                    const isActiveCell = isRowActive && isColActive
                    const description = describeHeatmapCell(x, y, value)
                    return (
                      <HeatmapCell
                        key={`${x}-${y}`}
                        x={x}
                        y={y}
                        xi={xi}
                        yi={yi}
                        value={value}
                        showValues={showValues}
                        backgroundColor={value != null ? colorFor(value) : 'var(--muted)'}
                        color={value != null ? inkFor(value) : undefined}
                        isRowActive={isRowActive}
                        isColActive={isColActive}
                        isActiveCell={isActiveCell}
                        isFocused={focusedCell?.x === x && focusedCell?.y === y}
                        tabIndex={effectiveRoving.x === x && effectiveRoving.y === y ? 0 : -1}
                        description={description}
                        onActivate={handleActivate}
                        onDeactivate={handleDeactivate}
                        onFocusCell={handleFocusCell}
                        onBlurCell={handleBlurCell}
                        onNavigate={handleNavigate}
                        registerRef={registerRef}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="shrink-0">
            <HeatmapLegend min={min} max={max} valueLabel={valueLabel} clipped={model.clipped} />
          </div>
        </div>
      </div>
      {typeof document !== 'undefined' &&
        activeCell &&
        tooltipPosition &&
        createPortal(
          <div
            role="tooltip"
            data-veodyn-part="tooltip"
            aria-hidden="true"
            ref={(node) => measureTooltip(node)}
            className="pointer-events-none fixed z-50 rounded-md border bg-card px-3 py-2 text-sm text-card-foreground shadow-md"
            style={{
              maxWidth: TOOLTIP_HALF_WIDTH * 2,
              top: tooltipPosition.top,
              left: tooltipPosition.left,
              transform: tooltipPosition.placement === 'above' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
          >
            {activeDescription}
          </div>,
          portalContainer ?? document.body
        )}
    </div>
  )
}
