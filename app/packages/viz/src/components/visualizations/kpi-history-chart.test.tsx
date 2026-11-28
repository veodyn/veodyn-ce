import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DEFAULT_DISPLAY_PATTERNS } from '../../lib/date-pattern'
import { formatDateTime } from '../../lib/format-datetime'
import { renderWithProviders } from '@/test/utils'
import { KpiHistoryChart, HistoryTooltip } from './kpi-history-chart'
import type { HistoryReading } from './kpi-history-summary'

const EUROPEAN_TWELVE_HOUR = { dateFormat: 'DD/MM/YYYY', timeFormat: 'hh:mm A' }

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 240,
    height: 64,
    top: 0,
    left: 0,
    bottom: 64,
    right: 240,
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

const FIRST: HistoryReading = { at: '2026-07-20T00:00:00Z', value: 72 }
const MIDDLE: HistoryReading = { at: '2026-07-21T00:00:00Z', value: 86 }
const LAST: HistoryReading = { at: '2026-07-22T00:00:00Z', value: 94 }

const history: HistoryReading[] = [FIRST, MIDDLE, LAST]

describe('KpiHistoryChart', () => {
  it('renders an SVG for non-empty history', () => {
    const { container } = renderWithProviders(<KpiHistoryChart history={history} />)

    expect(container.querySelector('[data-testid="kpi-history-chart"]')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeInTheDocument()
  })

  it('explains the empty state instead of rendering a blank box', () => {
    const { container } = renderWithProviders(<KpiHistoryChart history={[]} />)

    expect(screen.getByText(/No readings yet/i)).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })

  it('carries the readings in its accessible name, in the KPI unit', () => {
    renderWithProviders(<KpiHistoryChart history={history} unit="snapshots/hr" />)

    const label = screen.getByRole('img').getAttribute('aria-label') ?? ''
    expect(label).toContain('3 readings')
    expect(label).toContain('Started at 72 snapshots/hr')
    expect(label).toContain('ended at 94 snapshots/hr')
    expect(label).toContain('low 72 snapshots/hr')
    expect(label).toContain('high 94 snapshots/hr')
  })

  it('does not announce a time range for readings drawn out of order', () => {
    renderWithProviders(<KpiHistoryChart history={[LAST, FIRST, MIDDLE]} unit="%" />)

    const label = screen.getByRole('img').getAttribute('aria-label') ?? ''
    expect(label).not.toMatch(/readings from .+ to /)
    expect(label).toContain('drawn in the order the query returned them rather than in time order')
    expect(label).toContain('First plotted 94%')
    expect(label).toContain('last plotted 86%')
    expect(label).toContain('low 72%')
  })

  it('announces the time range when the readings are in order', () => {
    renderWithProviders(<KpiHistoryChart history={history} unit="%" />)

    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/3 readings from .+ to .+\./)
  })

  it('says so plainly when there is only one reading', () => {
    renderWithProviders(<KpiHistoryChart history={[FIRST]} unit="%" />)

    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('one reading, 72%')
  })

  it('gives the reading and its timestamp, in the KPI unit', () => {
    render(<HistoryTooltip active payload={[{ payload: MIDDLE }]} unit="snapshots/hr" patterns={DEFAULT_DISPLAY_PATTERNS} />)

    expect(screen.getByText('86 snapshots/hr')).toBeInTheDocument()
    expect(screen.getByText(formatDateTime(MIDDLE.at, DEFAULT_DISPLAY_PATTERNS.dateFormat, DEFAULT_DISPLAY_PATTERNS.timeFormat))).toBeInTheDocument()
    expect(screen.queryByText(MIDDLE.at)).not.toBeInTheDocument()
  })

  it('writes that timestamp in the configured display format', () => {
    render(<HistoryTooltip active payload={[{ payload: MIDDLE }]} patterns={EUROPEAN_TWELVE_HOUR} />)

    expect(screen.getByText(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} (AM|PM)$/)).toBeInTheDocument()
  })

  it('renders nothing when no point is active', () => {
    const { container } = render(<HistoryTooltip payload={[{ payload: MIDDLE }]} patterns={DEFAULT_DISPLAY_PATTERNS} />)

    expect(container).toBeEmptyDOMElement()
  })
})
