import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'

const { omittedFromEnd } = vi.hoisted(() => ({ omittedFromEnd: new Set<string>() }))

vi.mock('d3-cloud', () => {
  const factory = () => {
    let words: Array<{ text: string; size: number }> = []
    let endCb: (placed: unknown[]) => void = () => {}
    const layout = {
      size: () => layout,
      padding: () => layout,
      font: () => layout,
      fontSize: () => layout,
      rotate: () => layout,
      random: () => layout,
      words: (w: Array<{ text: string; size: number }>) => {
        words = w
        return layout
      },
      on: (_event: string, cb: (placed: unknown[]) => void) => {
        endCb = cb
        return layout
      },
      start: () => {
        const placed = words
          .filter((w) => !omittedFromEnd.has(w.text))
          .map((w, i) => ({ ...w, x: i * 10, y: i * 5, rotate: 0 }))
        endCb(placed)
        return layout
      },
      stop: () => layout,
    }
    return layout
  }
  return { default: factory }
})

import { resolveSeriesColor } from '../../lib/chart-colors'
import { FILLABLE_PANEL_HEIGHT } from '../../lib/chart-marks'
import { WordCloudRenderer } from './word-cloud-renderer'

function sizingBoxOf(container: HTMLElement): HTMLElement {
  const box = container.querySelector('svg')?.parentElement
  if (!box) throw new Error('expected the svg to be wrapped in a sizing box')
  return box
}

function viz(options: Record<string, unknown>): MockVisualization {
  return { id: 1, type: 'WORD_CLOUD', name: 'Word Cloud', description: '', options, created_at: '', updated_at: '' }
}

const data: QueryResultData = {
  columns: [{ name: 'text', friendly_name: 'text', type: 'string' }],
  rows: [{ text: 'bus bus train' }],
}

function textForWord(container: HTMLElement, word: string): Element {
  const nodes = Array.from(container.querySelectorAll('text'))
  const node = nodes.find((n) => n.textContent === word)
  if (!node) throw new Error(`expected a rendered <text> for word "${word}"`)
  return node
}

describe('WordCloudRenderer', () => {
  it('degrades to a muted message when the word column is unset', () => {
    render(<WordCloudRenderer visualization={viz({})} data={data} />)
    expect(screen.getByText(/requires a word column/i)).toBeInTheDocument()
  })

  it('renders the no-data state instead of an empty svg when the column is unset', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({})} data={data} />)
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })

  it('renders the no-data state instead of an empty svg when filters exclude every word', () => {
    const { container } = render(
      <WordCloudRenderer visualization={viz({ column: 'text', wordCountLimit: { min: 100 } })} data={data} />,
    )
    expect(screen.getByText(/no words to display/i)).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })

  it('never throws on a fully degraded input with no columns and no rows at all', () => {
    expect(() =>
      render(<WordCloudRenderer visualization={viz({})} data={{ columns: [], rows: [] }} />),
    ).not.toThrow()
    render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={{ columns: [], rows: [] }} />)
    expect(screen.getAllByText(/word cloud requires a word column|no words to display/i)[0]).toBeInTheDocument()
  })

  it('renders each word as SVG text colored from the palette', async () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    await waitFor(() => expect(container.querySelectorAll('text').length).toBe(2))
    expect(screen.getByText('bus')).toBeInTheDocument()
    expect(screen.getByText('train')).toBeInTheDocument()
    const fills = Array.from(container.querySelectorAll('text')).map((t) => t.getAttribute('fill'))
    expect(fills.every((f) => f?.startsWith('var(--chart-'))).toBe(true)
  })

  it('sizes each placed word by its own fontSize from the model, not a shared default', async () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    await waitFor(() => expect(container.querySelectorAll('text').length).toBe(2))
    const busNode = textForWord(container, 'bus')
    const trainNode = textForWord(container, 'train')
    expect(busNode.getAttribute('font-size')).toBe('100')
    expect(trainNode.getAttribute('font-size')).toBe('10')
  })

  it('assigns each word the exact palette color resolveSeriesColor gives its rank, not a shared fallback', async () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    await waitFor(() => expect(container.querySelectorAll('text').length).toBe(2))
    const busFill = textForWord(container, 'bus').getAttribute('fill')
    const trainFill = textForWord(container, 'train').getAttribute('fill')
    expect(busFill).toBe(resolveSeriesColor('bus', 0))
    expect(trainFill).toBe(resolveSeriesColor('train', 1))
    expect(busFill).not.toBe(trainFill)
  })

  it('routes the mocked layout end-event positions to each word transform', async () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    await waitFor(() =>
      expect(textForWord(container, 'train').getAttribute('transform')).toBe('translate(10, 5) rotate(0)'),
    )
    expect(textForWord(container, 'bus').getAttribute('transform')).toBe('translate(0, 0) rotate(0)')
  })

  it('sizes the svg as a percentage of its box, not at a fixed pixel square', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('100%')
    expect(svg?.getAttribute('height')).toBe('100%')
    const ABSOLUTE_LENGTH = /^\d+(\.\d+)?(px)?$/
    expect(svg?.getAttribute('width')).not.toMatch(ABSOLUTE_LENGTH)
    expect(svg?.getAttribute('height')).not.toMatch(ABSOLUTE_LENGTH)
  })

  it('does not pin the svg size in CSS, which would outrank the percentage attributes', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    const svg = container.querySelector('svg')

    expect(svg?.style.width).toBe('')
    expect(svg?.style.height).toBe('')
    expect(svg?.getAttribute('class') ?? '').not.toMatch(/\b[wh]-\S+/)
  })

  it('keeps the viewBox that the percentage size scales against', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 480 480')
  })

  it('scales the layout uniformly and centres it in a box that is not square', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    const preserve = container.querySelector('svg')?.getAttribute('preserveAspectRatio')
    expect(preserve).toBe('xMidYMid meet')
    expect(preserve).not.toContain('slice')
  })

  it('gives the svg a definite height to resolve against without hardcoding pixels', () => {
    const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
    const box = sizingBoxOf(container)
    expect(box).toHaveStyle({ height: FILLABLE_PANEL_HEIGHT })
    expect(box.className).not.toMatch(/h-\[\d/)
  })

  it('does not render a word the mocked layout omits from its end payload', async () => {
    omittedFromEnd.add('train')
    try {
      const { container } = render(<WordCloudRenderer visualization={viz({ column: 'text' })} data={data} />)
      await waitFor(() => expect(container.querySelectorAll('text').length).toBe(1))
      expect(screen.getByText('bus')).toBeInTheDocument()
      expect(screen.queryByText('train')).not.toBeInTheDocument()
    } finally {
      omittedFromEnd.clear()
    }
  })
})
