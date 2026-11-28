import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { LineAreaChart } from './line-area-chart'
import { BarChart } from './bar-chart'
import { ScatterChart } from './scatter-chart'
import type { ResolvedChartConfig } from './resolve-config'
import type { QueryResultData } from '../../../types/viz-data'

function rectOf(width: number, height: number): DOMRect {
  return {
    width,
    height,
    top: 0,
    left: 0,
    bottom: height,
    right: width,
    x: 0,
    y: 0,
    toJSON() {
      return this
    },
  } as DOMRect
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const inLegend = this.closest?.('.recharts-legend-wrapper') != null
    return inLegend ? rectOf(0, 0) : rectOf(800, 400)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const config: ResolvedChartConfig = {
  chartType: 'line',
  xCol: 'ts',
  yRightCols: [],
  effectiveYCols: ['value'],
  indexed: false,
  stacking: 'disabled',
  xIsDatetime: true,
  xHasTime: true,
  swappedAxes: false,
  reverseX: false,
  showDataLabels: false,
  donut: false,
  seriesOptions: {},
  yAxis: [],
  referenceLines: [],
}

const ISO_PATTERNS = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' }

const rows = [
  { ts: '2026-07-22 15:22:25.919', value: 4 },
  { ts: '2026-07-22 15:38:25.919', value: 6 },
  { ts: '2026-07-22 16:04:25.919', value: 2 },
]
const TIME_FRACTION = 16 / 42

const data: QueryResultData = {
  columns: [
    { name: 'ts', friendly_name: 'ts', type: 'datetime' },
    { name: 'value', friendly_name: 'value', type: 'integer' },
  ],
  rows,
}

function xTickLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.recharts-xAxis-tick-labels text')).map(
    (node) => node.textContent ?? '',
  )
}

function lineVertexXs(container: HTMLElement): number[] {
  const d = container.querySelector('.recharts-line-curve')?.getAttribute('d') ?? ''
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  const xs: number[] = []
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    if ((i / 2) % 3 === 0) xs.push(numbers[i])
  }
  return xs
}

function scatterPointXs(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('.recharts-symbols')).map((node) => {
    const match = /translate\((-?\d+(?:\.\d+)?)/.exec(node.getAttribute('transform') ?? '')
    return match == null ? NaN : Number(match[1])
  })
}

function barXs(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('.recharts-rectangle')).map((node) =>
    Number(node.getAttribute('x')),
  )
}

function middleFraction(xs: number[]): number {
  return (xs[1] - xs[0]) / (xs[2] - xs[0])
}

describe('LineAreaChart datetime x axis', () => {
  it('spaces points by the time between them, not one step per row', () => {
    const { container } = render(
      <LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={ISO_PATTERNS} />,
    )
    const xs = lineVertexXs(container)

    expect(xs).toHaveLength(3)
    expect(middleFraction(xs)).toBeCloseTo(TIME_FRACTION, 3)
  })

  it('labels ticks on round boundaries the rows themselves never contain', () => {
    const { container } = render(
      <LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={ISO_PATTERNS} />,
    )
    const labels = xTickLabels(container)

    expect(labels).toContain('15:30')
    expect(labels.some((label) => label.includes('15:22:25.919'))).toBe(false)
  })

  it('states the date once, under the first tick', () => {
    const { container } = render(
      <LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={ISO_PATTERNS} />,
    )

    expect(xTickLabels(container).filter((label) => label === '2026-07-22')).toHaveLength(1)
  })
})

describe('ScatterChart datetime x axis', () => {
  const scatterConfig = { ...config, chartType: 'scatter' as const }

  it('spaces points by the time between them, not one step per row', () => {
    const { container } = render(<ScatterChart config={scatterConfig} data={data} patterns={ISO_PATTERNS} />)
    const xs = scatterPointXs(container)

    expect(xs).toHaveLength(3)
    expect(middleFraction(xs)).toBeCloseTo(TIME_FRACTION, 3)
  })

  it('spaces a grouped scatter by time too', () => {
    const groupedConfig = { ...scatterConfig, seriesCol: 'region' }
    const groupedData: QueryResultData = {
      columns: [...data.columns, { name: 'region', friendly_name: 'region', type: 'string' }],
      rows: [
        { ...rows[0], region: 'north' },
        { ...rows[1], region: 'south' },
        { ...rows[2], region: 'north' },
      ],
    }

    const { container } = render(<ScatterChart config={groupedConfig} data={groupedData} patterns={ISO_PATTERNS} />)
    const xs = scatterPointXs(container).sort((a, b) => a - b)

    expect(xs).toHaveLength(3)
    expect(middleFraction(xs)).toBeCloseTo(TIME_FRACTION, 3)
  })

  it('labels ticks on round boundaries and states the date once', () => {
    const { container } = render(<ScatterChart config={scatterConfig} data={data} patterns={ISO_PATTERNS} />)
    const labels = xTickLabels(container)

    expect(labels).toContain('15:30')
    expect(labels.some((label) => label.includes('15:22:25.919'))).toBe(false)
    expect(labels.filter((label) => label === '2026-07-22')).toHaveLength(1)
  })
})

describe('BarChart datetime x axis', () => {
  const barConfig = { ...config, chartType: 'bar' as const, yAxis: [{ rangeMin: 0 }] }

  it('keeps bars on equal category bands', () => {
    const { container } = render(<BarChart config={barConfig} chartData={rows} data={data} patterns={ISO_PATTERNS} />)
    const xs = barXs(container)

    expect(xs).toHaveLength(3)
    expect(middleFraction(xs)).toBeCloseTo(0.5, 3)
  })

  it('still shortens its tick labels to the span, rather than printing whole timestamps', () => {
    const { container } = render(<BarChart config={barConfig} chartData={rows} data={data} patterns={ISO_PATTERNS} />)
    const labels = xTickLabels(container)

    expect(labels.length).toBeGreaterThan(0)
    for (const label of labels) {
      expect(label).toMatch(/^\d{2}:\d{2}$/)
    }
    expect(labels).toContain('15:22')
  })
})

describe('one display setting, every date a chart writes', () => {
  const EUROPEAN_TWELVE_HOUR = { dateFormat: 'DD/MM/YYYY', timeFormat: 'hh:mm A' }

  it('labels the ticks, the date line under them, and the accessible summary alike', () => {
    const { container, getByRole } = render(
      <LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={EUROPEAN_TWELVE_HOUR} />,
    )
    const labels = xTickLabels(container)

    expect(labels).toContain('03:30 PM')
    expect(labels).toContain('22/07/2026')
    expect(labels).not.toContain('15:30')
    expect(getByRole('img').getAttribute('aria-label')).toContain('22/07/2026 03:22:25 PM')
  })

  it('carries the setting through a scatter and a bar chart too', () => {
    const scatter = render(<ScatterChart config={{ ...config, chartType: 'scatter' }} data={data} patterns={EUROPEAN_TWELVE_HOUR} />)

    expect(xTickLabels(scatter.container)).toContain('03:30 PM')
    scatter.unmount()

    const bar = render(
      <BarChart
        config={{ ...config, chartType: 'bar', yAxis: [{ rangeMin: 0 }] }}
        chartData={rows}
        data={data}
        patterns={EUROPEAN_TWELVE_HOUR}
      />,
    )

    const barLabels = xTickLabels(bar.container).map((label) => label.replace(/\s+/g, ''))

    expect(barLabels).toContain('03:22PM')
  })
})
