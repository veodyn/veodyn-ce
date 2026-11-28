import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import type { MockVisualization, QueryResultData } from '../../../types/viz-data'
import { resolveChartConfig } from './resolve-config'
import { ScatterChart } from './scatter-chart'

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    const height = this.classList.contains('recharts-legend-wrapper') ? 24 : 400
    return {
      width: 800,
      height,
      top: 0,
      left: 0,
      bottom: height,
      right: 800,
      x: 0,
      y: 0,
      toJSON() {
        return this
      },
    } as DOMRect
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const columns: QueryResultData['columns'] = [
  { name: 'at', friendly_name: 'At', type: 'integer' },
  { name: 'weight', friendly_name: 'Weight', type: 'integer' },
  { name: 'value', friendly_name: 'Value', type: 'integer' },
]

const rows = [
  { at: 1, weight: 0, value: 10 },
  { at: 2, weight: 1, value: 20 },
  { at: 3, weight: 2, value: 30 },
  { at: 4, weight: 4, value: 40 },
]

const data: QueryResultData = { columns, rows }

function bubble(columnMapping: Record<string, string>): MockVisualization {
  return {
    id: 1,
    type: 'CHART',
    name: 'Bubble',
    description: '',
    options: { globalSeriesType: 'bubble', columnMapping },
    created_at: '2026-07-21T00:00:00Z',
    updated_at: '2026-07-21T00:00:00Z',
  } as MockVisualization
}

function renderChart(result: QueryResultData, columnMapping: Record<string, string>): HTMLElement {
  const config = resolveChartConfig(bubble(columnMapping), result)
  const { container } = render(
    <ScatterChart config={config} data={result} patterns={DEFAULT_DISPLAY_PATTERNS} />
  )
  return container
}

function renderBubble(
  columnMapping: Record<string, string>,
  ownRows: Record<string, unknown>[] = rows
): HTMLElement {
  return renderChart({ columns, rows: ownRows }, columnMapping)
}

const otherNames: QueryResultData = {
  columns: [
    { name: 'ts', friendly_name: 'Ts', type: 'integer' },
    { name: 'trips', friendly_name: 'Trips', type: 'integer' },
    { name: 'pop_density', friendly_name: 'Pop density', type: 'float' },
    { name: 'weight', friendly_name: 'Weight', type: 'integer' },
  ],
  rows: [
    { ts: 1, trips: 10, pop_density: 1, weight: 4 },
    { ts: 2, trips: 20, pop_density: 2, weight: 2 },
    { ts: 3, trips: 40, pop_density: 4, weight: 1 },
  ],
}

function markRadii(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('.recharts-symbols')).map((mark) => {
    const d = mark.getAttribute('d') ?? ''
    const radius = /^M\s*(-?[\d.]+)/.exec(d)?.[1]
    if (radius == null) throw new Error(`Not a circle symbol path: "${d}"`)
    return Number(radius)
  })
}

const MIN_AREA = 64
const MAX_AREA = 1024
const areaOf = (radius: number) => Math.PI * radius ** 2

const SMALLEST = Math.sqrt(MIN_AREA / Math.PI)
const LARGEST = Math.sqrt(MAX_AREA / Math.PI)

const ascending = (radii: number[]) => [...radii].sort((a, b) => a - b)

describe('bubble size channel', () => {
  it('sizes every mark by the column mapped to size', () => {
    const radii = markRadii(renderBubble({ at: 'x', value: 'y', weight: 'size' }))

    expect(radii).toHaveLength(rows.length)
    expect(new Set(radii).size).toBe(rows.length)
    expect(radii).toEqual(ascending(radii))
    expect(radii[0]).toBeCloseTo(SMALLEST, 2)
    expect(radii[radii.length - 1]).toBeCloseTo(LARGEST, 2)
  })

  it('scales mark area from zero, not from the smallest value present', () => {
    const radii = markRadii(
      renderBubble({ at: 'x', value: 'y', weight: 'size' }, [
        { at: 1, weight: 5, value: 10 },
        { at: 2, weight: 10, value: 20 },
      ])
    )

    expect(areaOf(radii[1])).toBeCloseTo(MAX_AREA, 0)
    expect(areaOf(radii[0])).toBeCloseTo((MIN_AREA + MAX_AREA) / 2, 0)
  })

  it('draws a bubble with no size column as plain, evenly sized points', () => {
    const radii = markRadii(renderBubble({ at: 'x', value: 'y' }))

    expect(radii).toHaveLength(rows.length)
    expect(new Set(radii).size).toBe(1)
    expect(radii[0]).toBeCloseTo(SMALLEST, 2)
  })

  it('keeps the size column out of the y series it is inferring', () => {
    const config = resolveChartConfig(bubble({ at: 'x', weight: 'size' }), data)

    expect(config.sizeCol).toBe('weight')
    expect(config.effectiveYCols).toEqual(['value'])
  })

  it('still sizes the marks when y is inferred rather than mapped', () => {
    const radii = markRadii(renderBubble({ at: 'x', weight: 'size' }))

    expect(new Set(radii).size).toBe(rows.length)
    expect(radii[radii.length - 1]).toBeCloseTo(LARGEST, 2)
  })

  it('sizes marks by the mapped column even when it is not called weight', () => {
    const mapping = { ts: 'x', trips: 'y', pop_density: 'size' }

    expect(resolveChartConfig(bubble(mapping), otherNames).sizeCol).toBe('pop_density')

    const radii = markRadii(renderChart(otherNames, mapping))
    expect(radii).toHaveLength(otherNames.rows.length)
    expect(radii).toEqual(ascending(radii))
    expect(areaOf(radii[0])).toBeCloseTo(MIN_AREA + (MAX_AREA - MIN_AREA) / 4, 0)
    expect(radii[radii.length - 1]).toBeCloseTo(LARGEST, 2)
  })

  it('drops a size column the result no longer has', () => {
    const mapping = { at: 'x', value: 'y', old_weight: 'size' }

    expect(resolveChartConfig(bubble(mapping), data).sizeCol).toBeUndefined()

    const radii = markRadii(renderBubble(mapping))
    expect(radii).toHaveLength(rows.length)
    expect(new Set(radii).size).toBe(1)
    expect(radii[0]).toBeCloseTo(SMALLEST, 2)
  })

  it('refuses to size marks by a column holding a negative value', () => {
    const negative = [
      { at: 1, weight: -10, value: 10 },
      { at: 2, weight: -1, value: 20 },
      { at: 3, weight: 0, value: 30 },
      { at: 4, weight: 1, value: 40 },
    ]
    const result: QueryResultData = { columns, rows: negative }

    expect(resolveChartConfig(bubble({ at: 'x', value: 'y', weight: 'size' }), result).sizeCol)
      .toBeUndefined()

    const radii = markRadii(renderBubble({ at: 'x', value: 'y', weight: 'size' }, negative))
    expect(radii).toHaveLength(negative.length)
    expect(new Set(radii).size).toBe(1)
    expect(radii[0]).toBeCloseTo(SMALLEST, 2)

    expect(resolveChartConfig(bubble({ at: 'x', weight: 'size' }), result).effectiveYCols)
      .toEqual(['value'])
  })
})
