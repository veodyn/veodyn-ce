export const LINE_MARK = {
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export const AREA_FILL_OPACITY = 0.1

export const ACTIVE_DOT = {
  r: 4,
  strokeWidth: 2,
  stroke: 'var(--card)',
} as const

export const AXIS_CURSOR = { stroke: 'var(--border)' } as const

export const BAND_CURSOR = { fill: 'var(--muted)', fillOpacity: 0.5 } as const

export const MAX_BAR_SIZE = 24

export const BAR_GAP = 2

export const STACK_SEGMENT_GAP = { stroke: 'var(--card)', strokeWidth: 2 } as const

const BAR_RADIUS = 4

interface BarRadiusInput {
  layout: 'horizontal' | 'vertical'
  isDataEnd: boolean
  hasNegative: boolean
}

export function barRadius({
  layout,
  isDataEnd,
  hasNegative,
}: BarRadiusInput): number | [number, number, number, number] {
  if (!isDataEnd || hasNegative) return 0
  return layout === 'vertical'
    ? [0, BAR_RADIUS, BAR_RADIUS, 0]
    : [BAR_RADIUS, BAR_RADIUS, 0, 0]
}

export function hasNegativeValue(rows: Record<string, unknown>[], seriesNames: string[]): boolean {
  return rows.some((row) => seriesNames.some((name) => Number(row[name]) < 0))
}

export const CHART_INITIAL_DIMENSION = { width: -1, height: 1 } as const

export const CHART_FILL_VAR = '--chart-frame-fill'

export const FILLABLE_PANEL_HEIGHT = `var(${CHART_FILL_VAR}, 400px)`
