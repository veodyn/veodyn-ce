import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { HeatmapRenderer } from './heatmap-renderer'

const visualization: MockVisualization = {
  id: 1,
  type: 'HEATMAP',
  name: 'Test heatmap',
  description: '',
  options: { columnMapping: { quarter: 'x', team: 'y', deals: 'value' } },
  created_at: '2026-07-21T00:00:00Z',
  updated_at: '2026-07-21T00:00:00Z',
}

const columns: QueryResultData['columns'] = [
  { name: 'quarter', friendly_name: 'Fiscal Quarter', type: 'string' },
  { name: 'team', friendly_name: 'Sales Team', type: 'string' },
  { name: 'deals', friendly_name: 'Deals Closed', type: 'integer' },
]

const data: QueryResultData = {
  columns,
  rows: [
    { quarter: 'Q1', team: 'Middle', deals: 12 },
    { quarter: 'Q1', team: 'Spike', deals: 30 },
    { quarter: 'Q1', team: 'Steady', deals: 20 },
    { quarter: 'Q2', team: 'Middle', deals: 12 },
    { quarter: 'Q2', team: 'Spike', deals: 1 },
    { quarter: 'Q2', team: 'Steady', deals: 20 },
  ],
}

function renderedRowOrder(): string[] {
  const grid = screen.getByRole('grid')
  return within(grid)
    .getAllByRole('rowheader')
    .map((el) => el.textContent ?? '')
}

describe('HeatmapRenderer axis titles', () => {
  it('names the x and y columns beside the grid, by their friendly names', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    expect(screen.getByText('Fiscal Quarter')).toBeInTheDocument()
    expect(screen.getByText('Sales Team')).toBeInTheDocument()
  })

  it('falls back to the raw column name when the result set gives no friendly name', () => {
    const bare: QueryResultData = {
      columns: columns.map((c) => ({ ...c, friendly_name: '' })),
      rows: data.rows,
    }
    render(<HeatmapRenderer visualization={visualization} data={bare} />)

    expect(screen.getByText('quarter')).toBeInTheDocument()
    expect(screen.getByText('team')).toBeInTheDocument()
  })

  it('carries both axis names in the grid own accessible name', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    expect(screen.getByRole('grid')).toHaveAccessibleName('Deals Closed heatmap, Fiscal Quarter by Sales Team')
  })
})

describe('HeatmapRenderer row order', () => {
  it('renders rows in first-appearance order by default', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    expect(renderedRowOrder()).toEqual(['Middle', 'Spike', 'Steady'])
  })

  it('renders rows in the model total order when the option asks for it', () => {
    render(
      <HeatmapRenderer
        visualization={{ ...visualization, options: { ...visualization.options, sortRows: 'total' } }}
        data={data}
      />
    )

    expect(renderedRowOrder()).toEqual(['Steady', 'Spike', 'Middle'])
  })

  it('renders rows in the model peak order when the option asks for it, which is a different order again', () => {
    render(
      <HeatmapRenderer
        visualization={{ ...visualization, options: { ...visualization.options, sortRows: 'peak' } }}
        data={data}
      />
    )

    expect(renderedRowOrder()).toEqual(['Spike', 'Steady', 'Middle'])
  })

  it('keeps each row cells with their own row after a sort', () => {
    render(
      <HeatmapRenderer
        visualization={{ ...visualization, options: { ...visualization.options, sortRows: 'peak' } }}
        data={data}
      />
    )

    const spikeRow = screen.getByRole('rowheader', { name: 'Spike' }).closest('[role="row"]')
    expect(spikeRow).not.toBeNull()
    expect(within(spikeRow as HTMLElement).getByLabelText('Q1 / Spike: 30')).toBeInTheDocument()
    expect(within(spikeRow as HTMLElement).getByLabelText('Q2 / Spike: 1')).toBeInTheDocument()
  })
})
