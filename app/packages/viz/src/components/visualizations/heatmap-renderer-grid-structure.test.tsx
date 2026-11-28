import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { HeatmapRenderer } from './heatmap-renderer'

const visualization: MockVisualization = {
  id: 1,
  type: 'HEATMAP',
  name: 'Test heatmap',
  description: '',
  options: {
    columnMapping: {
      weekday: 'x',
      period: 'y',
      count: 'value',
    },
  },
  created_at: '2026-07-21T00:00:00Z',
  updated_at: '2026-07-21T00:00:00Z',
}

const data: QueryResultData = {
  columns: [
    { name: 'weekday', friendly_name: 'Weekday', type: 'string' },
    { name: 'period', friendly_name: 'Period', type: 'string' },
    { name: 'count', friendly_name: 'Count', type: 'integer' },
  ],
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 12 },
    { weekday: 'Tuesday', period: 'Evening', count: 34 },
  ],
}

describe('HeatmapRenderer grid structure', () => {
  it('owns one row per y category plus one header row, all with role="row"', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const grid = screen.getByRole('grid')
    expect(within(grid).getAllByRole('row')).toHaveLength(3)
  })

  it('has ONLY role="row" elements as the direct children of role="grid"', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const grid = screen.getByRole('grid')
    const directChildren = Array.from(grid.children)
    expect(directChildren.length).toBeGreaterThan(0)
    for (const child of directChildren) {
      expect(child).toHaveAttribute('role', 'row')
    }
  })

  it('has ONLY gridcell/columnheader/rowheader elements as the direct children of each row', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const grid = screen.getByRole('grid')
    const rows = within(grid).getAllByRole('row')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const children = Array.from(row.children)
      expect(children.length).toBeGreaterThan(0)
      for (const child of children) {
        expect(['gridcell', 'columnheader', 'rowheader']).toContain(child.getAttribute('role'))
      }
    }
  })

  it('never nests one role="row" inside another', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const grid = screen.getByRole('grid')
    const rows = within(grid).getAllByRole('row')
    for (const row of rows) {
      expect(within(row).queryAllByRole('row')).toHaveLength(0)
    }
  })

  it('gives the header row one columnheader per x category, plus the blank corner cell', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const headerRow = screen.getByRole('columnheader', { name: 'Monday' }).closest('[role="row"]')
    expect(headerRow).not.toBeNull()
    expect(within(headerRow as HTMLElement).getAllByRole('columnheader')).toHaveLength(3)
  })

  it('gives each data row exactly one rowheader (its y-category label) plus one gridcell per x category', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const morningRow = screen.getByRole('rowheader', { name: 'Morning' }).closest('[role="row"]')
    expect(morningRow).not.toBeNull()
    expect(within(morningRow as HTMLElement).getAllByRole('rowheader')).toHaveLength(1)
    expect(within(morningRow as HTMLElement).getAllByRole('gridcell')).toHaveLength(2)

    const eveningRow = screen.getByRole('rowheader', { name: 'Evening' }).closest('[role="row"]')
    expect(eveningRow).not.toBeNull()
    expect(within(eveningRow as HTMLElement).getAllByRole('rowheader')).toHaveLength(1)
    expect(within(eveningRow as HTMLElement).getAllByRole('gridcell')).toHaveLength(2)
  })

  it('names the y-axis label a rowheader, not a plain unlabelled div', () => {
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    expect(screen.getByRole('rowheader', { name: 'Morning' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Evening' })).toBeInTheDocument()
  })
})
