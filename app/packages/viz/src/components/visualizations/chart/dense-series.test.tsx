import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import { render, screen } from '@testing-library/react'
import { LineAreaChart } from './line-area-chart'
import { MAX_PLOTTED_ROWS } from './downsample'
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

const config: ResolvedChartConfig = {
  chartType: 'line',
  xCol: 'at',
  yRightCols: [],
  effectiveYCols: ['speed'],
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

const START = Date.parse('2026-07-24T00:00:00Z')
const SPIKE_AT = 60
const TROUGH_AT = 1_300
const rows = Array.from({ length: 1_440 }, (_, index) => ({
  at: new Date(START + index * 60_000).toISOString().slice(0, 19).replace('T', ' '),
  speed: index === SPIKE_AT ? 97 : index === TROUGH_AT ? -13 : 5 + (index % 4),
}))

const data: QueryResultData = {
  columns: [
    { name: 'at', friendly_name: 'At', type: 'datetime' },
    { name: 'speed', friendly_name: 'Speed', type: 'float' },
  ],
  rows,
}

function drawnPointCount(container: HTMLElement): number {
  const d = container.querySelector('.recharts-line-curve')?.getAttribute('d') ?? ''
  return (d.match(/[MLC]/g) ?? []).length
}

describe('a dense series', () => {
  it('draws far fewer points than the query returned', () => {
    const { container } = render(
      <LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />
    )

    const drawn = drawnPointCount(container)
    expect(drawn).toBeGreaterThan(0)
    expect(drawn).toBeLessThanOrEqual(MAX_PLOTTED_ROWS)
    expect(drawn).toBeLessThan(rows.length)
  })

  it('still reports the true range in its accessible summary', () => {
    render(<LineAreaChart variant="line" config={config} chartData={rows} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)

    const summary = screen.getByRole('img').getAttribute('aria-label') ?? ''

    expect(summary).toContain('97')
    expect(summary).toContain('-13')
  })

  it('leaves a short series alone', () => {
    const few = rows.slice(0, 10)
    const { container } = render(
      <LineAreaChart variant="line" config={config} chartData={few} data={{ ...data, rows: few }} patterns={DEFAULT_DISPLAY_PATTERNS} />
    )

    expect(drawnPointCount(container)).toBe(few.length)
  })
})
