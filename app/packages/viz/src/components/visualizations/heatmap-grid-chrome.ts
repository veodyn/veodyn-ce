export const GRID_HOST_BOUND = 'flex-1'

export const GRID_VIEWPORT_BOUND = 'max-h-[70vh]'

export const GRID_MIN_HEIGHT = 'min-h-[8rem]'

export const AXIS_TITLE_VIEWPORT_BOUND = 'max-h-[50vh]'

export const STICKY_ROW_HEADER = 'sticky left-0 z-20 bg-card'
export const STICKY_COLUMN_HEADER = 'sticky top-0 z-30 bg-card'
export const STICKY_CORNER = 'sticky left-0 top-0 z-40 bg-card'

export const ROW_HEADER_MIN_WIDTH = '4rem'

export const ROW_HEADER_CELL = 'max-w-48 px-2 py-1 text-right text-xs'

export const ROW_HEADER_LABEL = 'block max-h-8 overflow-hidden [overflow-wrap:anywhere]'

export function heatmapGridColumns(xCategoryCount: number): string {
  return `minmax(${ROW_HEADER_MIN_WIDTH}, auto) repeat(${xCategoryCount}, minmax(2.5rem, 1fr))`
}
