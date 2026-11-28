import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { StatNumber } from './stat-number'
import { useReducedMotion } from '@/hooks/use-reduced-motion'

vi.mock('@/hooks/use-reduced-motion', () => ({
  useReducedMotion: vi.fn(() => true),
}))

afterEach(() => {
  resetStores()
  vi.mocked(useReducedMotion).mockReturnValue(true)
})

describe('StatNumber (reduced motion, deterministic)', () => {
  it('renders the final value formatted with toLocaleString and the label', () => {
    renderWithProviders(<StatNumber value={1234567} label="Active Feeds" />)

    expect(screen.getByText('Active Feeds')).toBeInTheDocument()
    expect(screen.getByText('1,234,567')).toBeInTheDocument()
  })

  it('renders the value in the mono tabular-nums role', () => {
    renderWithProviders(<StatNumber value={42} label="Count" />)

    const value = screen.getByText('42')
    expect(value).toHaveClass('font-mono', 'tabular-nums')
  })

  it('renders a DeltaChip when delta is provided', () => {
    renderWithProviders(<StatNumber value={99} unit="%" delta={3.2} />)

    const chip = screen.getByText(/\+3\.2%/)
    expect(chip).toBeInTheDocument()
    expect(chip.querySelector('svg')).toHaveClass('lucide-arrow-up')
  })

  it('does not render a DeltaChip when delta is not provided', () => {
    renderWithProviders(<StatNumber value={99} />)
    expect(screen.queryByText(/^[+-]/)).not.toBeInTheDocument()
  })

  it('renders a fill-bar proportional to value/target when target is provided', () => {
    renderWithProviders(<StatNumber value={82} target={100} label="Quota" />)

    const bar = screen.getByTestId('stat-fillbar')
    expect(bar).toHaveStyle({ width: '82%' })
  })

  it('clamps the fill-bar width to 100% when value exceeds target', () => {
    renderWithProviders(<StatNumber value={150} target={100} />)

    const bar = screen.getByTestId('stat-fillbar')
    expect(bar).toHaveStyle({ width: '100%' })
  })

  it('clamps the fill-bar width to 0% when value is negative', () => {
    renderWithProviders(<StatNumber value={-10} target={100} />)

    const bar = screen.getByTestId('stat-fillbar')
    expect(bar).toHaveStyle({ width: '0%' })
  })

  it('does not render a fill-bar when target is not provided', () => {
    renderWithProviders(<StatNumber value={82} />)
    expect(screen.queryByTestId('stat-fillbar')).not.toBeInTheDocument()
  })

  it('appends % directly for a percent unit', () => {
    renderWithProviders(<StatNumber value={99} unit="%" />)
    expect(screen.getByText('99%')).toBeInTheDocument()
  })

  it('renders other units after a space', () => {
    renderWithProviders(<StatNumber value={142} unit="ms" />)
    expect(screen.getByText(/142\s*ms/)).toBeInTheDocument()
  })

  it('renders the exact non-integer settled value instead of rounding it away', () => {
    renderWithProviders(<StatNumber value={99.95} label="Uptime" />)
    expect(screen.getByText('99.95')).toBeInTheDocument()
    expect(screen.queryByText('100')).not.toBeInTheDocument()
  })
})

describe('StatNumber (real motion path, rAF count-up)', () => {
  afterEach(() => {
    vi.mocked(useReducedMotion).mockReturnValue(true)
  })

  it('animates to and settles on the final value via the rAF loop', async () => {
    vi.mocked(useReducedMotion).mockReturnValue(false)
    renderWithProviders(<StatNumber value={250} label="Live" />)

    expect(await screen.findByText('250')).toBeInTheDocument()
  })

  it('replays the refresh pulse when refreshKey changes without hanging', async () => {
    vi.mocked(useReducedMotion).mockReturnValue(false)
    const { rerender } = renderWithProviders(<StatNumber value={10} refreshKey={1} />)
    expect(await screen.findByText('10')).toBeInTheDocument()

    rerender(<StatNumber value={20} refreshKey={2} />)
    expect(await screen.findByText('20')).toBeInTheDocument()
  })
})

describe('StatNumber (hydration flip and edge cases)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.mocked(useReducedMotion).mockReturnValue(true)
  })

  it('re-runs the count-up from 0 after the reduced-motion true to false flip', () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      return frames.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)

    vi.mocked(useReducedMotion).mockReturnValue(true)
    const { rerender } = renderWithProviders(<StatNumber value={1000} label="Movers" />)
    expect(screen.getByText('1,000')).toBeInTheDocument()

    vi.mocked(useReducedMotion).mockReturnValue(false)
    rerender(<StatNumber value={1000} label="Movers" />)

    clock = 180
    act(() => {
      frames.shift()?.(clock)
    })
    expect(screen.queryByText('1,000')).not.toBeInTheDocument()

    clock = 360
    act(() => {
      let cb = frames.shift()
      while (cb) {
        cb(clock)
        cb = frames.shift()
      }
    })
    expect(screen.getByText('1,000')).toBeInTheDocument()
  })

  it('renders a 0% fill-bar (not NaN%) when target is 0', () => {
    renderWithProviders(<StatNumber value={0} target={0} />)
    const bar = screen.getByTestId('stat-fillbar')
    expect(bar).toHaveStyle({ width: '0%' })
  })

  it('settles exactly on a non-integer value after animating (no float rounding drift)', () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      return frames.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)

    vi.mocked(useReducedMotion).mockReturnValue(false)
    renderWithProviders(<StatNumber value={99.955} label="Uptime" />)

    clock = 360
    act(() => {
      let cb = frames.shift()
      while (cb) {
        cb(clock)
        cb = frames.shift()
      }
    })

    expect(screen.getByText('99.955')).toBeInTheDocument()
    expect(screen.queryByText('99.96')).not.toBeInTheDocument()
  })
})
