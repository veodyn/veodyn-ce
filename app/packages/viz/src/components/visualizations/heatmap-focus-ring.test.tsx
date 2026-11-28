import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { HeatmapRenderer } from './heatmap-renderer'

const visualization: MockVisualization = {
  id: 1,
  type: 'HEATMAP',
  name: 'Test heatmap',
  description: '',
  options: { columnMapping: { weekday: 'x', period: 'y', count: 'value' } },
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

const HEAVY_RING = /\bring-2\b/

function stubCellRect(el: HTMLElement, left: number, top: number) {
  const rect = {
    left,
    top,
    right: left + 40,
    bottom: top + 20,
    width: 40,
    height: 20,
    x: left,
    y: top,
    toJSON: () => ({}),
  }
  el.getBoundingClientRect = () => rect as DOMRect
}

describe('HeatmapRenderer focus ring against pointer state', () => {
  it('keeps the focus ring when the pointer leaves the focused cell', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const focused = screen.getByLabelText('Monday / Morning: 12')
    await user.tab()
    expect(focused).toHaveFocus()

    await user.hover(focused)
    await user.unhover(focused)

    expect(focused).toHaveFocus()
    expect(focused.className).toMatch(HEAVY_RING)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Monday / Morning: 12')
  })

  it('keeps the focus ring on the focused cell while the pointer is on a different one', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const focused = screen.getByLabelText('Monday / Morning: 12')
    const elsewhere = screen.getByLabelText('Tuesday / Evening: 34')
    await user.tab()
    expect(focused).toHaveFocus()

    await user.hover(elsewhere)

    expect(focused).toHaveFocus()
    expect(focused.className).toMatch(HEAVY_RING)
    expect(elsewhere.className).toMatch(HEAVY_RING)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Tuesday / Evening: 34')

    await user.unhover(elsewhere)

    expect(focused).toHaveFocus()
    expect(focused.className).toMatch(HEAVY_RING)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Monday / Morning: 12')
    expect(screen.getByRole('columnheader', { name: 'Monday' }).className).toMatch(/\bfont-semibold\b/)
    expect(screen.getByRole('columnheader', { name: 'Tuesday' }).className).not.toMatch(/\bfont-semibold\b/)
  })

  it('re-anchors the tooltip onto the focused cell when the pointer leaves another one', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)

    const focused = screen.getByLabelText('Monday / Morning: 12')
    const elsewhere = screen.getByLabelText('Tuesday / Evening: 34')
    stubCellRect(focused, 200, 300)
    stubCellRect(elsewhere, 600, 300)

    await user.tab()
    expect(focused).toHaveFocus()
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveStyle({ left: '220px' })

    await user.hover(elsewhere)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveStyle({ left: '620px' })

    await user.unhover(elsewhere)
    const tooltip = screen.getByRole('tooltip', { hidden: true })
    expect(tooltip).toHaveTextContent('Monday / Morning: 12')
    expect(tooltip).toHaveStyle({ left: '220px' })
  })

  it('drops the focus ring once focus genuinely leaves the cell', async () => {
    const user = userEvent.setup()
    render(
      <>
        <button>after</button>
        <HeatmapRenderer visualization={visualization} data={data} />
      </>
    )

    const focused = screen.getByLabelText('Monday / Morning: 12')
    await user.tab()
    await user.tab()
    expect(focused).toHaveFocus()

    await user.tab()
    expect(focused).not.toHaveFocus()
    expect(focused.className).not.toMatch(HEAVY_RING)
  })
})
