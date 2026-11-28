import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_DISPLAY_PATTERNS } from '../../../lib/date-pattern'
import { render, screen, within } from '@testing-library/react'
import { ScatterChart } from './scatter-chart'
import type { ResolvedChartConfig } from './resolve-config'
import type { QueryResultData } from '../../../types/viz-data'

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

const config: ResolvedChartConfig = {
  chartType: 'scatter',
  xCol: 'x',
  yRightCols: [],
  seriesCol: 'region',
  effectiveYCols: ['y'],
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
}

const data: QueryResultData = {
  columns: [
    { name: 'x', friendly_name: 'X', type: 'integer' },
    { name: 'y', friendly_name: 'Y', type: 'integer' },
    { name: 'region', friendly_name: 'Region', type: 'string' },
  ],
  rows: [
    { x: 1, y: 10, region: 'North' },
    { x: 2, y: 20 },
  ],
}

describe('ScatterChart groupBy fallback label', () => {
  it('never shows the literal string "undefined" as a series name', () => {
    render(<ScatterChart config={config} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)

    expect(screen.queryByText('undefined')).not.toBeInTheDocument()
  })

  it('gives the row missing its series value an honest fallback label, not "undefined"', () => {
    render(<ScatterChart config={config} data={data} patterns={DEFAULT_DISPLAY_PATTERNS} />)

    const legend = screen.getByRole('list', { name: 'Chart legend' })
    const items = within(legend).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    const labels = items.map((li) => li.textContent)
    expect(labels).toContain('North')
    expect(labels).not.toContain('undefined')
  })

  it('groups an empty-string series value under the Ungrouped label and honors its stored color', () => {
    const { container } = render(
      <ScatterChart
        config={{ ...config, seriesOptions: { Ungrouped: { color: 'var(--chart-4)' } } }}
        data={{
          ...data,
          rows: [
            { x: 1, y: 10, region: 'North' },
            { x: 2, y: 20, region: '' },
          ],
        }}
        patterns={DEFAULT_DISPLAY_PATTERNS}
      />,
    )

    const legend = screen.getByRole('list', { name: 'Chart legend' })
    expect(within(legend).getByText('Ungrouped')).toBeInTheDocument()
    const fills = Array.from(container.querySelectorAll('.recharts-symbols')).map((mark) =>
      mark.getAttribute('fill'),
    )
    expect(fills).toContain('var(--chart-4)')
  })
})
