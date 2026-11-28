import { createElement, memo } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import type { HeatmapCellProps } from './heatmap-cell'
import { HeatmapRenderer } from './heatmap-renderer'

const { renders } = vi.hoisted(() => ({ renders: [] as string[] }))

vi.mock('./heatmap-cell', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./heatmap-cell')>()
  const Counting = memo(function HeatmapCell(props: HeatmapCellProps) {
    renders.push(`${props.x} ${props.y}`)
    return createElement(actual.HeatmapCell, props)
  })
  return { ...actual, HeatmapCell: Counting }
})

const visualization: MockVisualization = {
  id: 1,
  type: 'HEATMAP',
  name: 'Test heatmap',
  description: '',
  options: { columnMapping: { weekday: 'x', period: 'y', count: 'value' } },
  created_at: '2026-07-21T00:00:00Z',
  updated_at: '2026-07-21T00:00:00Z',
}

const X = ['Monday', 'Tuesday', 'Wednesday']
const Y = ['Morning', 'Midday', 'Evening']
const data: QueryResultData = {
  columns: [
    { name: 'weekday', friendly_name: 'Weekday', type: 'string' },
    { name: 'period', friendly_name: 'Period', type: 'string' },
    { name: 'count', friendly_name: 'Count', type: 'integer' },
  ],
  rows: X.flatMap((weekday, xi) => Y.map((period, yi) => ({ weekday, period, count: 10 + xi * 3 + yi }))),
}

function renderCounts(): Record<string, number> {
  return renders.reduce<Record<string, number>>((acc, key) => {
    acc[key] = (acc[key] ?? 0) + 1
    return acc
  }, {})
}

describe('HeatmapCell re-render cost per pointer transition', () => {
  beforeEach(() => {
    renders.length = 0
  })

  it('exports a memoized component, so a stable prop set can skip a render at all', async () => {
    const actual = await vi.importActual<typeof import('./heatmap-cell')>('./heatmap-cell')
    expect(actual.HeatmapCell.$$typeof).toBe(Symbol.for('react.memo'))
  })

  it('re-renders only the hovered cell row and column, not the whole grid', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)
    expect(Object.values(renderCounts())).toEqual(Array(9).fill(1))

    renders.length = 0
    await user.hover(screen.getByLabelText('Monday / Morning: 10'))

    expect(renderCounts()).toEqual({
      'Monday Morning': 1,
      'Tuesday Morning': 1,
      'Wednesday Morning': 1,
      'Monday Midday': 1,
      'Monday Evening': 1,
    })
  })

  it('re-renders only the two affected bands when the pointer moves to an unrelated cell', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)
    await user.hover(screen.getByLabelText('Monday / Morning: 10'))

    renders.length = 0
    await user.hover(screen.getByLabelText('Wednesday / Evening: 18'))

    expect(renderCounts()).toEqual({
      'Monday Morning': 1,
      'Tuesday Morning': 1,
      'Wednesday Morning': 2,
      'Monday Midday': 1,
      'Monday Evening': 2,
      'Wednesday Midday': 1,
      'Tuesday Evening': 1,
      'Wednesday Evening': 1,
    })
  })

  it('re-renders only the two affected bands when KEYBOARD focus moves, not the whole grid', async () => {
    const user = userEvent.setup()
    render(<HeatmapRenderer visualization={visualization} data={data} />)
    await user.tab()
    expect(screen.getByLabelText('Monday / Morning: 10')).toHaveFocus()

    renders.length = 0
    await user.keyboard('{ArrowRight}')
    expect(screen.getByLabelText('Tuesday / Morning: 13')).toHaveFocus()

    const counts = renderCounts()
    expect(counts['Wednesday Midday']).toBeUndefined()
    expect(counts['Wednesday Evening']).toBeUndefined()
  })
})
