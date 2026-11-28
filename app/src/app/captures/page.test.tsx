import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/features/generated-registry', () => ({ FEATURES: {} }))

import { renderWithProviders, resetStores } from '@/test/utils'
import { useMockDataStore } from '@/stores/mock-data-store'
import CapturesPage from './page'

afterEach(() => resetStores())

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()

describe('CapturesPage', () => {
  it('renders a row per capture with a status label (icon + text, not color alone)', async () => {
    useMockDataStore.setState({
      captures: [
        {
          id: 'a',
          name: 'Alpha Feed',
          source: 'Src A',
          cadence: 'hourly',
          lastReceivedAt: minutesAgo(30),
          status: 'fresh',
          datasetCount: 2,
        },
        {
          id: 'b',
          name: 'Beta Feed',
          source: 'Src B',
          cadence: 'daily',
          lastReceivedAt: minutesAgo(60 * 24 * 20),
          status: 'down',
          datasetCount: 1,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    expect(screen.getByRole('heading', { name: 'Captures' })).toBeInTheDocument()
    expect(await screen.findByText('Alpha Feed')).toBeInTheDocument()
    expect(screen.getByText('Beta Feed')).toBeInTheDocument()
    expect(screen.getByText('Fresh')).toBeInTheDocument()
    expect(screen.getByText('Down')).toBeInTheDocument()
    expect(screen.getByText('hourly')).toBeInTheDocument()
  })

  it('derives status from cadence and last received rather than the stored value', async () => {
    useMockDataStore.setState({
      captures: [
        {
          id: 'late',
          name: 'Late Feed',
          source: 'Src',
          cadence: 'every 2 min',
          lastReceivedAt: minutesAgo(60 * 24 * 3),
          status: 'fresh',
          datasetCount: 0,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Late Feed')
    expect(screen.getByText('Down')).toBeInTheDocument()
    expect(screen.queryByText('Fresh')).not.toBeInTheDocument()
  })

  it('says when there is no cadence to judge a capture against', async () => {
    useMockDataStore.setState({
      captures: [
        {
          id: 'unscheduled',
          name: 'Unscheduled Feed',
          source: 'Src',
          cadence: 'not scheduled',
          lastReceivedAt: minutesAgo(1),
          status: 'fresh',
          datasetCount: 0,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Unscheduled Feed')
    expect(screen.getByText(/age is not checked/i)).toBeInTheDocument()
    expect(screen.getByText('as reported')).toBeInTheDocument()
    expect(screen.queryByText('not scheduled')).not.toBeInTheDocument()
  })

  it('keeps the cadence and claims nothing extra when the capture does declare one', async () => {
    useMockDataStore.setState({
      captures: [
        {
          id: 'scheduled',
          name: 'Scheduled Feed',
          source: 'Src',
          cadence: 'hourly',
          lastReceivedAt: minutesAgo(30),
          status: 'fresh',
          datasetCount: 0,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Scheduled Feed')
    expect(screen.getByText('hourly')).toBeInTheDocument()
    expect(screen.queryByText('as reported')).not.toBeInTheDocument()
  })

  it('shows no Metrics affected column when no feature fills it', async () => {
    useMockDataStore.setState({
      captures: [
        {
          id: 'gbfs',
          name: 'Bikeshare GBFS',
          source: 'gbfs',
          cadence: 'every 5 min',
          lastReceivedAt: minutesAgo(60 * 24 * 9),
          status: 'stale',
          datasetCount: 1,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Bikeshare GBFS')
    expect(screen.queryByRole('columnheader', { name: 'Metrics affected' })).not.toBeInTheDocument()
  })

  it('lets an operator declare how often a capture should deliver, and then checks it', async () => {
    const user = userEvent.setup()
    useMockDataStore.setState({
      captures: [
        {
          id: 'historical.q_capture_1',
          name: 'Unscheduled Feed',
          source: 'Src',
          cadence: 'not scheduled',
          lastReceivedAt: minutesAgo(60 * 24 * 10),
          status: 'fresh',
          datasetCount: 0,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Unscheduled Feed')
    expect(screen.getByText('as reported')).toBeInTheDocument()
    expect(screen.getByText('Fresh')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: /set the expected interval for Unscheduled Feed/i })
    )
    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'hourly' }))

    expect(await screen.findByText('hourly')).toBeInTheDocument()
    expect(screen.getByText('expected')).toBeInTheDocument()
    expect(screen.queryByText('as reported')).not.toBeInTheDocument()
    expect(screen.getByText('Down')).toBeInTheDocument()
    expect(screen.queryByText('Fresh')).not.toBeInTheDocument()
  })

  it('offers the alert only once an interval has been declared', async () => {
    const user = userEvent.setup()
    useMockDataStore.setState({
      captures: [
        {
          id: 'historical.q_capture_2',
          name: 'Quiet Feed',
          source: 'Src',
          cadence: 'not scheduled',
          lastReceivedAt: minutesAgo(1),
          status: 'fresh',
          datasetCount: 0,
        },
      ],
    })

    renderWithProviders(<CapturesPage />)

    await screen.findByText('Quiet Feed')
    expect(
      screen.queryByRole('button', { name: /alert me when Quiet Feed is late/i })
    ).not.toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: /set the expected interval for Quiet Feed/i })
    )
    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'hourly' }))

    const arm = await screen.findByRole('button', { name: /alert me when Quiet Feed is late/i })
    await user.click(arm)

    expect(
      await screen.findByRole('button', { name: /stop alerting when Quiet Feed is late/i })
    ).toBeInTheDocument()
  })
})
