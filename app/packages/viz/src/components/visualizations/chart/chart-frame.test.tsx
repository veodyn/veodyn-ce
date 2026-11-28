import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CHART_FILL_VAR, ChartFrame, chartFrameHeight } from './chart-frame'

describe('chartFrameHeight', () => {
  it('reserves nothing for a legend below two series', () => {
    const withLegend = chartFrameHeight({ seriesCount: 2, hasAxisBand: true })
    const withoutLegend = chartFrameHeight({ seriesCount: 1, hasAxisBand: true })

    expect(withoutLegend).toBeLessThan(withLegend)
  })

  it('reserves the same band for one series as for none', () => {
    expect(chartFrameHeight({ seriesCount: 1, hasAxisBand: true })).toBe(
      chartFrameHeight({ seriesCount: 0, hasAxisBand: true }),
    )
  })

  it('grows by a row once the legend wraps', () => {
    const oneRow = chartFrameHeight({ seriesCount: 4, hasAxisBand: true })
    const twoRows = chartFrameHeight({ seriesCount: 5, hasAxisBand: true })

    expect(twoRows - oneRow).toBe(24)
  })

  it('reserves nothing for an axis band a pie does not have', () => {
    const withAxis = chartFrameHeight({ seriesCount: 3, hasAxisBand: true })
    const withoutAxis = chartFrameHeight({ seriesCount: 3, hasAxisBand: false })

    expect(withAxis - withoutAxis).toBe(32)
  })

  it('keeps the plot area itself constant as chrome is added', () => {
    const bands = [
      chartFrameHeight({ seriesCount: 1, hasAxisBand: false }),
      chartFrameHeight({ seriesCount: 8, hasAxisBand: true }),
    ]

    expect(bands[1] - bands[0]).toBe(32 + 2 * 24)
  })

  it('keeps an ordinary chart no shorter than the fixed box it replaced', () => {
    expect(chartFrameHeight({ seriesCount: 1, hasAxisBand: true })).toBeGreaterThanOrEqual(384)
  })
})

describe('ChartFrame', () => {
  it('sizes the box to its content', () => {
    render(
      <ChartFrame seriesCount={2} hasAxisBand>
        <span>plot</span>
      </ChartFrame>,
    )

    expect(screen.getByTestId('chart-frame')).toHaveStyle({
      height: `var(--chart-frame-fill, ${chartFrameHeight({ seriesCount: 2, hasAxisBand: true })}px)`,
    })
  })

  it('renders its chart', () => {
    render(
      <ChartFrame seriesCount={1}>
        <span>plot</span>
      </ChartFrame>,
    )

    expect(screen.getByText('plot')).toBeInTheDocument()
  })

  it('caps itself at a bounded parent instead of forcing a nested scrollbar', () => {
    render(
      <ChartFrame seriesCount={1}>
        <span>plot</span>
      </ChartFrame>,
    )

    expect(screen.getByTestId('chart-frame')).toHaveClass('max-h-full')
  })

  it('names the plot for assistive technology', () => {
    render(
      <ChartFrame seriesCount={2} hasAxisBand summary="Line chart. Series: a, b.">
        <span>plot</span>
      </ChartFrame>,
    )

    expect(screen.getByRole('img', { name: 'Line chart. Series: a, b.' })).toBeInTheDocument()
  })

  it('leaves the frame unnamed when no summary is supplied', () => {
    render(
      <ChartFrame seriesCount={2} hasAxisBand>
        <span>plot</span>
      </ChartFrame>,
    )

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('puts the image role on the plot wrapper, not the frame', () => {
    render(
      <ChartFrame seriesCount={2} hasAxisBand summary="Line chart. Series: a, b.">
        <span>plot</span>
      </ChartFrame>,
    )

    const frame = screen.getByTestId('chart-frame')
    expect(frame).not.toHaveAttribute('role', 'img')
    expect(frame).toContainElement(screen.getByRole('img'))
  })
})

describe('ChartFrame fill opt-in', () => {
  it('defers to an ancestor that asked for a height', () => {
    render(
      <div style={{ [CHART_FILL_VAR]: 'max(24rem, calc(100vh - 16rem))' } as React.CSSProperties}>
        <ChartFrame seriesCount={1}>
          <span>plot</span>
        </ChartFrame>
      </div>
    )

    expect(screen.getByTestId('chart-frame')).toHaveStyle({
      height: `var(--chart-frame-fill, ${chartFrameHeight({ seriesCount: 1 })}px)`,
    })
  })

  it('names the property in one place, so a caller cannot misspell it', () => {
    expect(CHART_FILL_VAR).toBe('--chart-frame-fill')
  })
})
