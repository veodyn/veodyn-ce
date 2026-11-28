import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import { render, screen } from '@testing-library/react'
import { LineAreaChart } from './line-area-chart'
import { BarChart } from './bar-chart'
import { INDEXED_AXIS_LABEL_TEXT } from './axis-config'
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

function baseConfig(overrides: Partial<ResolvedChartConfig> = {}): ResolvedChartConfig {
  return {
    chartType: 'line',
    xCol: 'day',
    yRightCols: [],
    effectiveYCols: ['value'],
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

const chartData = [
  { day: 'Mon', value: 10 },
  { day: 'Tue', value: 20 },
]

const data: QueryResultData = {
  columns: [
    { name: 'day', friendly_name: 'Day', type: 'string' },
    { name: 'value', friendly_name: 'Value', type: 'integer' },
  ],
  rows: chartData,
}

describe('the value axis names itself as an index when config.indexed is true', () => {
  it('LineAreaChart\'s left axis', () => {
    const { unmount } = render(
      <LineAreaChart variant="line" config={baseConfig({ indexed: true })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />,
    )
    expect(screen.getByText(INDEXED_AXIS_LABEL_TEXT)).toBeInTheDocument()
    unmount()

    render(<LineAreaChart variant="line" config={baseConfig({ indexed: false })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)
    expect(screen.queryByText(INDEXED_AXIS_LABEL_TEXT)).not.toBeInTheDocument()
  })

  it('BarChart\'s left axis, ordinary horizontal-bars layout', () => {
    const { unmount } = render(<BarChart config={baseConfig({ indexed: true })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)
    expect(screen.getByText(INDEXED_AXIS_LABEL_TEXT)).toBeInTheDocument()
    unmount()

    render(<BarChart config={baseConfig({ indexed: false })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)
    expect(screen.queryByText(INDEXED_AXIS_LABEL_TEXT)).not.toBeInTheDocument()
  })

  it('BarChart\'s bottom value axis, swapped (vertical bars) layout', () => {
    const { unmount } = render(
      <BarChart config={baseConfig({ indexed: true, swappedAxes: true })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />,
    )
    expect(screen.getByText(INDEXED_AXIS_LABEL_TEXT)).toBeInTheDocument()
    unmount()

    render(<BarChart config={baseConfig({ indexed: false, swappedAxes: true })} chartData={chartData} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)
    expect(screen.queryByText(INDEXED_AXIS_LABEL_TEXT)).not.toBeInTheDocument()
  })
})
