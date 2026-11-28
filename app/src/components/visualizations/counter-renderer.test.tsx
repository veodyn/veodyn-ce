import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MockVisualization, QueryResultData } from '@/lib/mock-data'
import { required } from '@/lib/required'
import { CounterRenderer } from '@veodyn/viz/components/visualizations/counter-renderer'

function viz(options: Record<string, unknown>): MockVisualization {
  return {
    id: 1, type: 'COUNTER', name: 'Test counter', description: '',
    options, created_at: '2026-07-21T00:00:00Z', updated_at: '2026-07-21T00:00:00Z',
  }
}

const data: QueryResultData = {
  columns: [
    { name: 'vehicle_id', friendly_name: 'Vehicle', type: 'string' },
    { name: 'speed', friendly_name: 'Speed', type: 'float' },
  ],
  rows: [
    { vehicle_id: 'a', speed: 30 },
    { vehicle_id: 'b', speed: 45 },
    { vehicle_id: 'c', speed: 12 },
  ],
}

describe('CounterRenderer countRow', () => {
  it('shows the row count when countRow is true', () => {
    render(
      <CounterRenderer
        visualization={viz({ countRow: true, counterLabel: 'Active vehicles' })}
        data={data}
      />,
    )
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('Active vehicles')).toBeInTheDocument()
  })

  it('counts rows even when no counterColName is set', () => {
    render(<CounterRenderer visualization={viz({ countRow: true })} data={{ columns: [], rows: [] }} />)
    expect(screen.getByText('0')).toBeInTheDocument()
  })

  it('still reads a cell value when countRow is not set', () => {
    render(
      <CounterRenderer
        visualization={viz({ counterColName: 'speed', rowNumber: 2 })}
        data={data}
      />,
    )
    expect(screen.getByText('45')).toBeInTheDocument()
  })

  it('keeps an aspect ratio so a size-contained box cannot collapse under an auto-height parent', () => {
    const { container } = render(
      <CounterRenderer visualization={viz({ countRow: true })} data={data} />,
    )
    const box = required(
      container.querySelector('[class*="container-type:size"]'),
      'counter box',
    )

    expect(box.className).toContain('aspect-[4/1]')
    expect(box.className).toContain('h-full')
  })

  it('drops the label and trend rather than the value when the box is short', () => {
    const { container } = render(
      <CounterRenderer
        visualization={viz({ counterColName: 'speed', rowNumber: 1, targetValue: 40 })}
        data={data}
      />,
    )
    const box = required(container.querySelector('[class*="container-type:size"]'), 'counter box')
    const label = required(box.lastElementChild, 'counter label')

    expect(label.className).toContain('[@container_(max-height:4.5rem)]:hidden')
    expect(required(box.firstElementChild, 'counter value').className).not.toContain('hidden')
  })
})

describe('CounterRenderer caption', () => {
  function named(name: string): MockVisualization {
    return { ...viz({}), name }
  }

  it('does not caption the number with the type Redash named it after', () => {
    render(<CounterRenderer visualization={named('Counter')} data={data} />)

    expect(screen.queryByText('Counter')).not.toBeInTheDocument()
    expect(screen.getByText('vehicle_id')).toBeInTheDocument()
  })

  it('keeps a name somebody actually wrote', () => {
    render(<CounterRenderer visualization={named('Active fleet vehicles')} data={data} />)

    expect(screen.getByText('Active fleet vehicles')).toBeInTheDocument()
  })

  it('still prefers the configured counterLabel over both', () => {
    render(
      <CounterRenderer
        visualization={{ ...viz({ counterLabel: 'Vehicles on the road' }), name: 'Counter' }}
        data={data}
      />
    )

    expect(screen.getByText('Vehicles on the road')).toBeInTheDocument()
  })
})
