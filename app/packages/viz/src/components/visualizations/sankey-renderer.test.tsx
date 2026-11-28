import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { SankeyRenderer, SankeyTooltip } from './sankey-renderer'

const visualization: MockVisualization = {
  id: 1,
  type: 'SANKEY',
  name: 'Sankey',
  description: '',
  options: {
    columnMapping: {
      from: 'source',
      to: 'target',
      amount: 'value',
    },
  },
  created_at: '',
  updated_at: '',
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 640, height: 368, top: 0, left: 0, bottom: 368, right: 640, x: 0, y: 0,
    toJSON() { return this },
  } as DOMRect)
})

afterEach(() => vi.restoreAllMocks())

const flow: QueryResultData = {
  columns: [
    { name: 'from', friendly_name: 'From', type: 'string' },
    { name: 'to', friendly_name: 'To', type: 'string' },
    { name: 'amount', friendly_name: 'Amount', type: 'integer' },
  ],
  rows: [
    { from: 'A', to: 'B', amount: 2 },
    { from: 'B', to: 'C', amount: 1 },
  ],
}

describe('SankeyRenderer', () => {
  it('draws a node per distinct endpoint and a link per row', () => {
    const { container } = render(<SankeyRenderer visualization={visualization} data={flow} />)

    expect(container.querySelectorAll('.recharts-sankey-nodes rect')).toHaveLength(3)
    expect(container.querySelectorAll('.recharts-sankey-link')).toHaveLength(2)
    for (const name of ['A', 'B', 'C']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
  })

  it('renders nothing rather than invalid SVG when the box has no size', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0, x: 0, y: 0,
      toJSON() { return this },
    } as DOMRect)

    const { container } = render(<SankeyRenderer visualization={visualization} data={flow} />)

    expect(container.querySelectorAll('rect')).toHaveLength(0)
    expect(container.innerHTML).not.toContain('NaN')
  })

  it('renders an empty state when there are insufficient columns', () => {
    const data: QueryResultData = {
      columns: [
        { name: 'from', friendly_name: 'From', type: 'string' },
        { name: 'to', friendly_name: 'To', type: 'string' },
      ],
      rows: [{ from: 'A', to: 'B' }],
    }

    render(<SankeyRenderer visualization={{ ...visualization, options: {} }} data={data} />)

    expect(screen.getByText('Sankey requires source, target, and value columns.')).toBeInTheDocument()
  })
})

function entry(name: string, value: number, payload: Record<string, unknown>) {
  return { name, value, payload, graphicalItemId: 'sankey' }
}

describe('SankeyTooltip', () => {
  it('names both ends of a link and carries no hardcoded colour', () => {
    const { container } = render(
      <SankeyTooltip
        active
        payload={[entry('A - B', 12, { source: 0, target: 1, value: 12 })]}
      />
    )

    expect(screen.getByText('A - B')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(container.firstElementChild).toHaveClass('bg-card')
    expect(container.innerHTML).not.toMatch(/rgb\(|#[0-9a-f]{3,6}/i)
  })

  it('names a node when the pointer is on one rather than on a link', () => {
    render(<SankeyTooltip active payload={[entry('C', 3, { name: 'C', value: 3 })]} />)

    expect(screen.getByText('C')).toBeInTheDocument()
  })

  it('renders nothing when it is not active or has no payload', () => {
    const { container: idle } = render(<SankeyTooltip payload={[entry('A - B', 1, {})]} />)
    const { container: empty } = render(<SankeyTooltip active payload={[]} />)

    expect(idle).toBeEmptyDOMElement()
    expect(empty).toBeEmptyDOMElement()
  })
})
