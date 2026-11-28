import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import type { QueryResultData } from '../../../types/viz-data'
import { LineAreaChart } from './line-area-chart'
import type { ResolvedChartConfig } from './resolve-config'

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

const baseConfig: ResolvedChartConfig = {
  chartType: 'line',
  xCol: 'day',
  yRightCols: [],
  effectiveYCols: ['revenue', 'orders'],
  indexed: false,
  stacking: 'disabled',
  xIsDatetime: true,
  xHasTime: false,
  swappedAxes: false,
  reverseX: false,
  showDataLabels: false,
  donut: false,
  seriesOptions: {},
  yAxis: [],
  referenceLines: [],
}

const chartData = [
  { day: '2026-01-01', revenue: 10, orders: 3 },
  { day: '2026-01-02', revenue: 20, orders: 5 },
  { day: '2026-01-03', revenue: 15, orders: 4 },
]

const data: QueryResultData = {
  columns: [
    { name: 'day', friendly_name: 'Day', type: 'date' },
    { name: 'revenue', friendly_name: 'Revenue', type: 'integer' },
    { name: 'orders', friendly_name: 'Orders', type: 'integer' },
  ],
  rows: chartData,
}

function renderWith(seriesOptions: ResolvedChartConfig['seriesOptions']) {
  const { container } = render(
    <LineAreaChart
      variant="line"
      config={{ ...baseConfig, seriesOptions }}
      chartData={chartData}
      data={data}
      patterns={DEFAULT_DISPLAY_PATTERNS}
    />
  )
  return container
}

const bars = (c: HTMLElement) => c.querySelectorAll('.recharts-bar')
const lines = (c: HTMLElement) => c.querySelectorAll('.recharts-line')

describe('LineAreaChart combo series', () => {
  it('draws a series marked as bars with bars, not with a line', () => {
    const container = renderWith({ revenue: { type: 'column' }, orders: { type: 'line' } })
    expect(bars(container)).toHaveLength(1)
    expect(lines(container)).toHaveLength(1)
  })

  it('accepts this app own bar spelling as well as Redash column', () => {
    expect(bars(renderWith({ revenue: { type: 'bar' }, orders: { type: 'line' } }))).toHaveLength(1)
  })

  it('leaves a chart with no per-series types entirely as lines', () => {
    const container = renderWith({})
    expect(bars(container)).toHaveLength(0)
    expect(lines(container)).toHaveLength(2)
  })

  it('still honours area, so the branch added here did not displace it', () => {
    const container = renderWith({ revenue: { type: 'area' }, orders: { type: 'column' } })
    expect(container.querySelectorAll('.recharts-area')).toHaveLength(1)
    expect(bars(container)).toHaveLength(1)
  })
})

describe('LineAreaChart combo series on the right axis', () => {
  function renderRight(seriesOptions: ResolvedChartConfig['seriesOptions']) {
    const { container } = render(
      <LineAreaChart
        variant="line"
        config={{
          ...baseConfig,
          effectiveYCols: ['revenue'],
          yRightCols: ['orders'],
          seriesOptions,
        }}
        chartData={chartData}
        data={data}
        patterns={DEFAULT_DISPLAY_PATTERNS}
      />
    )
    return container
  }

  it('draws a right-axis series marked as bars with bars', () => {
    const container = renderRight({ orders: { type: 'column' } })
    expect(bars(container)).toHaveLength(1)
    expect(lines(container)).toHaveLength(1)
  })

  it('leaves an unmarked right-axis series as a line', () => {
    const container = renderRight({})
    expect(bars(container)).toHaveLength(0)
    expect(lines(container)).toHaveLength(2)
  })

  it('draws a right-axis series marked as area with an area', () => {
    const container = renderRight({ orders: { type: 'area' } })
    expect(container.querySelectorAll('.recharts-area')).toHaveLength(1)
  })

  it('honors a rename for a right-axis line series in the legend', () => {
    const container = renderRight({ orders: { name: 'Order count' } })
    expect(container.textContent).toContain('Order count')
  })

  it('honors a curve override for a right-axis line series', () => {
    const container = renderRight({ orders: { curve: 'linear' } })
    const paths = container.querySelectorAll('.recharts-line-curve')
    expect(paths).toHaveLength(2)
    const rightPath = paths[1]?.getAttribute('d') ?? ''
    expect(rightPath).not.toContain('C')
  })
})
