import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ChartTooltip } from './chart-tooltip'

const payload = [{ dataKey: 'value', name: 'value', value: 42, color: '#000', graphicalItemId: 'value' }]

const ISO_LIKE = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' }
const EUROPEAN_TWELVE_HOUR = { dateFormat: 'DD/MM/YYYY', timeFormat: 'hh:mm A' }

describe('ChartTooltip', () => {
  it('names a datetime x value in the configured format', () => {
    render(
      <ChartTooltip
        active
        payload={payload}
        label="2026-07-25T21:00:00"
        xIsDatetime
        xHasTime
        patterns={EUROPEAN_TWELVE_HOUR}
      />,
    )

    expect(screen.getByText('25/07/2026 09:00 PM')).toBeInTheDocument()
  })

  it('shows the date alone for a column with no clock time in it', () => {
    render(
      <ChartTooltip active payload={payload} label="2026-07-25" xIsDatetime patterns={EUROPEAN_TWELVE_HOUR} />,
    )

    expect(screen.getByText('25/07/2026')).toBeInTheDocument()
  })

  it('leaves a non-datetime x label exactly as the query returned it', () => {
    render(<ChartTooltip active payload={payload} label="Firefox" patterns={ISO_LIKE} />)

    expect(screen.getByText('Firefox')).toBeInTheDocument()
  })
})
