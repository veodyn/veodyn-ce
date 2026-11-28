import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import { BarChart } from './bar-chart'
import type { ResolvedChartConfig } from './resolve-config'
import type { QueryResultData } from '../../../types/viz-data'

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 800,
    height: 400,
    top: 0,
    left: 0,
    bottom: 400,
    right: 800,
    x: 0,
    y: 0,
    toJSON() {
      return this
    },
  } as DOMRect)
})

afterEach(() => {
  vi.restoreAllMocks()
})

const HIGHEST_VALUE = 100

const data: QueryResultData = {
  columns: [
    { name: 'route', friendly_name: 'route', type: 'string' },
    { name: 'trips', friendly_name: 'trips', type: 'integer' },
  ],
  rows: [
    { route: 'A', trips: 10 },
    { route: 'B', trips: 55 },
    { route: 'C', trips: HIGHEST_VALUE },
  ],
}

function config(overrides: Partial<ResolvedChartConfig> = {}): ResolvedChartConfig {
  return {
    chartType: 'bar',
    xCol: 'route',
    yRightCols: [],
    effectiveYCols: ['trips'],
    indexed: false,
    stacking: 'disabled',
    xIsDatetime: false,
    xHasTime: false,
    swappedAxes: false,
    reverseX: false,
    showDataLabels: false,
    donut: false,
    seriesOptions: {},
    yAxis: [],
    referenceLines: [],
    ...overrides,
  }
}

function farEndTick(container: HTMLElement): number {
  const values = Array.from(container.querySelectorAll('.recharts-cartesian-axis-tick-value'))
    .map((tick) => Number(tick.textContent))
    .filter((value) => Number.isFinite(value))

  return values[values.length - 1] ?? Number.NaN
}

describe('bar chart value axis headroom', () => {
  it('runs its horizontal value axis past the longest bar', () => {
    const { container } = render(
      <BarChart config={config({ swappedAxes: true })} chartData={data.rows} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />,
    )

    expect(farEndTick(container)).toBeGreaterThan(HIGHEST_VALUE)
  })

  it('runs its vertical value axis past the tallest bar', () => {
    const { container } = render(
      <BarChart config={config()} chartData={data.rows} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />,
    )

    expect(farEndTick(container)).toBeGreaterThan(HIGHEST_VALUE)
  })
})
