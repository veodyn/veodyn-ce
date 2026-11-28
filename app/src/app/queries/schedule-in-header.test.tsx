import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockQueries, type MockQuery } from '@/lib/mock-data'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { useMockDataStore } from '@/stores/mock-data-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import QueryViewPage from '@/app/queries/[queryId]/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const QUERY_ID = 4242

function seedQuery(overrides: Partial<MockQuery>) {
  const query: MockQuery = {
    ...mockQueries[0],
    id: QUERY_ID,
    name: 'Platform Dwell Time',
    can_edit: true,
    latest_query_data_id: null,
    schedule: null,
    ...overrides,
  }
  useMockDataStore.setState({ queries: [query] })
}

async function renderPage() {
  await act(async () => {
    renderWithProviders(<QueryViewPage params={Promise.resolve({ queryId: String(QUERY_ID) })} />)
  })
}

beforeEach(() => {
  resetStores()
  useAuthStore.setState({ isAuthenticated: true, isLoading: false })
})

afterEach(() => {
  resetStores()
  useMockDataStore.setState({ queries: mockQueries })
})

describe('the refresh schedule in the query header', () => {
  it('names the cadence beside the other header metadata', async () => {
    seedQuery({ schedule: { interval: 900, time: null, day_of_week: null, until: null } })
    await renderPage()

    expect(await screen.findByText('Refreshes every 15 minutes')).toBeInTheDocument()
  })

  it('reads the schedule off the query rather than printing one phrase for all', async () => {
    seedQuery({ schedule: { interval: 86400, time: '06:00', day_of_week: null, until: null } })
    await renderPage()

    expect(await screen.findByText('Refreshes daily at 06:00')).toBeInTheDocument()
    expect(screen.queryByText('Refreshes every 15 minutes')).not.toBeInTheDocument()
  })

  it('says an unscheduled query has no schedule, and offers to set one', async () => {
    seedQuery({ schedule: null })
    await renderPage()

    expect(await screen.findByRole('button', { name: 'No refresh schedule' })).toBeInTheDocument()
    expect(screen.queryByText(/^Refreshes/)).not.toBeInTheDocument()
  })

  it('opens the Schedule dialog from the unscheduled phrase too', async () => {
    const user = userEvent.setup()
    seedQuery({ schedule: null })
    await renderPage()

    await user.click(await screen.findByRole('button', { name: 'No refresh schedule' }))

    expect(screen.getByRole('dialog', { name: 'Schedule Query' })).toBeInTheDocument()
  })

  it('leaves the row alone for a reader who could not set one anyway', async () => {
    seedQuery({ schedule: null, can_edit: false })
    await renderPage()

    expect(await screen.findByText('Platform Dwell Time')).toBeInTheDocument()
    expect(screen.queryByText('No refresh schedule')).not.toBeInTheDocument()
  })

  it('opens the Schedule dialog when the cadence is clicked', async () => {
    const user = userEvent.setup()
    seedQuery({ schedule: { interval: 3600, time: null, day_of_week: null, until: null } })
    await renderPage()

    const control = await screen.findByRole('button', { name: 'Refreshes every hour' })
    expect(screen.queryByRole('dialog', { name: 'Schedule Query' })).not.toBeInTheDocument()

    await user.click(control)

    expect(screen.getByRole('dialog', { name: 'Schedule Query' })).toBeInTheDocument()
  })

  it('is plain text, not a control, for someone who cannot edit the query', async () => {
    seedQuery({
      can_edit: false,
      schedule: { interval: 900, time: null, day_of_week: null, until: null },
    })
    await renderPage()

    expect(await screen.findByText('Refreshes every 15 minutes')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Refreshes every 15 minutes' })
    ).not.toBeInTheDocument()
  })

  it('stays clickable for an admin, the way the overflow menu does', async () => {
    useAuthStore.setState({
      currentUser: buildCurrentUser({
        id: 9,
        name: 'Admin',
        email: 'admin@example.com',
        permissions: ['admin'],
      }),
    })
    seedQuery({
      can_edit: false,
      schedule: { interval: 900, time: null, day_of_week: null, until: null },
    })
    await renderPage()

    expect(
      await screen.findByRole('button', { name: 'Refreshes every 15 minutes' })
    ).toBeInTheDocument()
  })

  it('reports an expired schedule as ended instead of as a live cadence', async () => {
    seedQuery({
      schedule: { interval: 900, time: null, day_of_week: null, until: '2020-01-01' },
    })
    await renderPage()

    expect(await screen.findByText('Schedule ended 01/01/20')).toBeInTheDocument()
    expect(screen.queryByText('Refreshes every 15 minutes')).not.toBeInTheDocument()
  })
})
