import { getNiceTickValues } from 'recharts'
import type { NumberDomain } from 'recharts'
import type { RedashReferenceLine } from '../../../services/redash/visualization-options'
import type { ResolvedChartConfig } from './resolve-config'

export type YAxisDomain = (dataDomain: NumberDomain) => NumberDomain

export interface YAxisRenderProps {
  scale: 'linear' | 'log'
  domain: YAxisDomain
  niceTicks: 'none'
}

export const Y_AXIS_HEADROOM = 0.2

export const BASELINE_VALUE_DOMAIN: Readonly<[number, (dataMax: number) => number]> = [
  0,
  (dataMax) => dataMax * (1 + Y_AXIS_HEADROOM),
]

const TICK_COUNT = 5
const ALLOW_DECIMALS = true

export function headroomDomain(dataDomain: NumberDomain, scale: 'linear' | 'log'): NumberDomain {
  const [dataMin, dataMax] = dataDomain
  if (!Number.isFinite(dataMin) || !Number.isFinite(dataMax)) return dataDomain
  if (scale === 'log') {
    if (dataMin <= 0 || dataMax <= 0) return dataDomain
    return [dataMin, dataMax * (dataMax / dataMin) ** Y_AXIS_HEADROOM]
  }
  const floor = niceFloorFor(dataDomain)
  const ceiling = floor + (dataMax - floor) * (1 + Y_AXIS_HEADROOM)
  if (ceiling === floor) return dataDomain
  return [floor, ceiling]
}

function niceFloorFor([dataMin, dataMax]: NumberDomain): number {
  const ticks = getNiceTickValues([dataMin, dataMax], TICK_COUNT, ALLOW_DECIMALS)
  return Math.min(dataMin, ticks[0] ?? dataMin)
}

const LINEAR_HEADROOM_DOMAIN: YAxisDomain = (dataDomain) => headroomDomain(dataDomain, 'linear')
const LOG_HEADROOM_DOMAIN: YAxisDomain = (dataDomain) => headroomDomain(dataDomain, 'log')

function yDomainFor(
  scale: 'linear' | 'log',
  rangeMin: number | undefined,
  rangeMax: number | undefined,
): YAxisDomain {
  if (rangeMin == null && rangeMax == null) {
    return scale === 'log' ? LOG_HEADROOM_DOMAIN : LINEAR_HEADROOM_DOMAIN
  }
  return (dataDomain) => {
    const [paddedMin, paddedMax] = headroomDomain(dataDomain, scale)
    return [rangeMin ?? paddedMin, rangeMax ?? paddedMax]
  }
}

export function yAxisPropsFor(index: 0 | 1, config: ResolvedChartConfig): YAxisRenderProps {
  const axisOptions = config.yAxis[index]
  const scale: YAxisRenderProps['scale'] = config.indexed
    ? 'linear'
    : axisOptions?.type === 'logarithmic' ? 'log' : 'linear'
  const domain = config.indexed
    ? yDomainFor(scale, undefined, undefined)
    : yDomainFor(scale, axisOptions?.rangeMin, axisOptions?.rangeMax)
  return { scale, domain, niceTicks: 'none' }
}

export function referenceLinesFor(config: ResolvedChartConfig): RedashReferenceLine[] {
  if (!config.indexed) return config.referenceLines
  return config.referenceLines.filter((line) => line.axis === 'x')
}

export const AXIS_TICK = {
  fontSize: 12,
  fill: 'var(--muted-foreground)',
  fontVariantNumeric: 'tabular-nums',
} as const

export const AXIS_LINE = {
  stroke: 'var(--border)',
  tickLine: false,
} as const

export const GRID = {
  stroke: 'var(--border)',
  vertical: false,
} as const

export const ANNOTATION_LABEL_FONT_SIZE = 11

export const AXIS_LABEL = {
  fill: 'var(--muted-foreground)',
  fontSize: 12,
} as const

export const INDEXED_BASE_DESCRIPTION = 'own first nonzero value'

export const INDEXED_AXIS_LABEL_TEXT = `Indexed to 100 at its ${INDEXED_BASE_DESCRIPTION} (a series starting negative reads as -100)`

export function indexedYAxisLabel() {
  return {
    value: INDEXED_AXIS_LABEL_TEXT,
    angle: -90,
    position: 'insideLeft' as const,
    ...AXIS_LABEL,
  }
}

export function indexedXAxisLabel() {
  return {
    value: INDEXED_AXIS_LABEL_TEXT,
    position: 'insideBottom' as const,
    ...AXIS_LABEL,
  }
}
