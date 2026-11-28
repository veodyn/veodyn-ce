import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { resolveSeriesColor } from '../../lib/chart-colors'
import { FILLABLE_PANEL_HEIGHT } from '../../lib/chart-marks'
import { SunburstRenderer, SunburstTooltip } from './sunburst-renderer'

function viz(options: Record<string, unknown>): MockVisualization {
  return { id: 1, type: 'SUNBURST_SEQUENCE', name: 'Sunburst', description: '', options, created_at: '', updated_at: '' }
}

const data: QueryResultData = {
  columns: [
    { name: 'region', friendly_name: 'region', type: 'string' },
    { name: 'city', friendly_name: 'city', type: 'string' },
    { name: 'value', friendly_name: 'value', type: 'integer' },
  ],
  rows: [
    { region: 'West', city: 'LA', value: 10 },
    { region: 'West', city: 'SF', value: 5 },
    { region: 'East', city: 'NYC', value: 8 },
    { region: 'East', city: 'BOS', value: 3 },
  ],
}

const flat: QueryResultData = {
  columns: [
    { name: 'region', friendly_name: 'region', type: 'string' },
    { name: 'value', friendly_name: 'value', type: 'integer' },
  ],
  rows: [
    { region: 'West', value: 15 },
    { region: 'East', value: 11 },
  ],
}

function sectorLabelled(container: HTMLElement, total: string): Element {
  const label = Array.from(container.querySelectorAll('text')).find((t) => t.textContent === total)
  if (!label) throw new Error(`expected a sector labelled "${total}"`)
  const path = label.closest('g')?.querySelector('path')
  if (!path) throw new Error(`expected the sector labelled "${total}" to be drawn as a path`)
  return path
}

function fillOf(container: HTMLElement, total: string): string | null {
  return sectorLabelled(container, total).getAttribute('fill')
}

function attributeOf(container: HTMLElement, selector: string, attribute: string): (string | null)[] {
  return Array.from(container.querySelectorAll(selector)).map((element) => element.getAttribute(attribute))
}

function outermostRadius(container: HTMLElement): number {
  const radii = attributeOf(container, 'path.recharts-sector', 'd').flatMap((d) =>
    Array.from((d ?? '').matchAll(/A (\d+(?:\.\d+)?),/g), (match) => Number(match[1]))
  )
  return Math.max(...radii)
}

function availableRadius(container: HTMLElement): number {
  const surface = container.querySelector('svg.recharts-surface')
  return Math.min(Number(surface?.getAttribute('width')), Number(surface?.getAttribute('height'))) / 2
}

afterEach(() => vi.unstubAllGlobals())

describe('SunburstRenderer', () => {
  it('degrades to a muted message when there are no rows', () => {
    render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={{ columns: data.columns, rows: [] }} />)
    expect(screen.getByText(/no data to display/i)).toBeInTheDocument()
  })

  it('renders the no-data state instead of an empty chart when the tree is empty', () => {
    const { container } = render(
      <SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={{ columns: data.columns, rows: [] }} />,
    )
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })

  it('degrades rather than drawing equal wedges when every value is zero', () => {
    const zeroed = { columns: data.columns, rows: data.rows.map((row) => ({ ...row, value: 0 })) }
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={zeroed} />)

    expect(screen.getByText(/no data to display/i)).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })

  it('never throws on a fully degraded input with no columns and no rows at all', () => {
    expect(() => render(<SunburstRenderer visualization={viz({})} data={{ columns: [], rows: [] }} />)).not.toThrow()
    render(<SunburstRenderer visualization={viz({})} data={{ columns: [], rows: [] }} />)
    expect(screen.getAllByText(/no data to display/i)[0]).toBeInTheDocument()
  })

  it('draws one sector per non-root node, each with a real arc path', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const sectors = container.querySelectorAll('path.recharts-sector')

    expect(sectors).toHaveLength(6)
    for (const sector of Array.from(sectors)) {
      expect(sector.getAttribute('d')).toMatch(/^M/)
      expect(sector.getAttribute('d')).not.toContain('NaN')
    }
  })

  it('sums leaf values onto their ancestors, which recharts does not do itself', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const totals = Array.from(container.querySelectorAll('text')).map((t) => t.textContent)

    expect(totals).toContain('15')
    expect(totals).toContain('11')
  })

  it('keeps the accessible name on the box that now owns it', () => {
    render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    expect(screen.getByRole('img', { name: 'Sunburst' })).toBeInTheDocument()
  })

  it('sizes the chart as a percentage of its box, not at a fixed pixel square', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const chart = container.querySelector<HTMLElement>('.recharts-wrapper')

    expect(chart?.style.width).toBe('100%')
    expect(chart?.style.height).toBe('100%')
    const ABSOLUTE_LENGTH = /^\d+(\.\d+)?(px)?$/
    expect(chart?.style.width).not.toMatch(ABSOLUTE_LENGTH)
    expect(chart?.style.height).not.toMatch(ABSOLUTE_LENGTH)
  })

  it('keeps watching its box, so a tile resized after mount redraws', () => {
    const observed: Element[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(target: Element) {
          observed.push(target)
        }
        unobserve() {}
        disconnect() {}
      }
    )

    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)

    expect(observed).toContain(container.querySelector('.recharts-wrapper'))
  })

  it('gives the chart a definite height to resolve against without hardcoding pixels', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const box = container.firstElementChild as HTMLElement

    expect(box).toHaveStyle({ height: FILLABLE_PANEL_HEIGHT })
    expect(box.className).not.toMatch(/h-\[\d/)
  })

  it('spends the whole radius on rings, rather than the share of a root it never draws', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)

    expect(availableRadius(container)).toBeGreaterThan(0)
    expect(outermostRadius(container)).toBeCloseTo(availableRadius(container), 4)
  })

  it('spends the whole radius on a single-level tree too, the shape that loses the most', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={flat} />)

    expect(container.querySelectorAll('path.recharts-sector')).toHaveLength(2)
    expect(availableRadius(container)).toBeGreaterThan(0)
    expect(outermostRadius(container)).toBeCloseTo(availableRadius(container), 4)
  })

  it('colors every node from the palette, keyed on the top-level ancestor', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const fills = attributeOf(container, 'path.recharts-sector', 'fill')
    expect(fills.filter((fill) => !fill?.startsWith('var(--chart-'))).toEqual([])

    const west = fillOf(container, '15')
    const east = fillOf(container, '11')

    expect(fillOf(container, '10')).toBe(west)
    expect(fillOf(container, '5')).toBe(west)
    expect(fillOf(container, '8')).toBe(east)
    expect(fillOf(container, '3')).toBe(east)
    expect(west).not.toBe(east)

    const palette = new Set([resolveSeriesColor('a', 0), resolveSeriesColor('b', 1)])
    expect(palette.has(west ?? '')).toBe(true)
    expect(palette.has(east ?? '')).toBe(true)
  })

  it('strokes the sectors with a token, not the white recharts defaults to', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const strokes = attributeOf(container, 'path.recharts-sector', 'stroke')

    expect(strokes).not.toEqual([])
    expect(strokes.filter((stroke) => !stroke?.startsWith('var(--'))).toEqual([])
  })

  it('draws the sector labels in tokens, not recharts black glyphs on a white halo', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)
    const labels = attributeOf(container, 'text.recharts-text', 'fill')
    const halos = attributeOf(container, 'text.recharts-text', 'stroke')

    expect(labels).not.toEqual([])
    expect(labels.filter((fill) => !fill?.startsWith('var(--'))).toEqual([])
    expect(halos.filter((stroke) => !stroke?.startsWith('var(--'))).toEqual([])
  })

  it('wires the tooltip into the chart, so a hovered sector says which node it is', () => {
    const { container } = render(<SunburstRenderer visualization={viz({ valueColumn: 'value' })} data={data} />)

    fireEvent.mouseOver(sectorLabelled(container, '10'))

    const panel = screen.getByText('LA').closest('div.bg-card')
    expect(panel?.textContent).toContain('10')
    expect(panel?.innerHTML).not.toMatch(/rgb\(|#[0-9a-f]{3,6}/i)
  })
})

function entry(name: string, value: number) {
  return { name, value, dataKey: 'value', graphicalItemId: 'sunburst' }
}

describe('SunburstTooltip', () => {
  it('renders nothing when it is not active or has no payload', () => {
    const { container: idle } = render(<SunburstTooltip payload={[entry('LA', 10)]} />)
    const { container: empty } = render(<SunburstTooltip active payload={[]} />)

    expect(idle).toBeEmptyDOMElement()
    expect(empty).toBeEmptyDOMElement()
  })
})
