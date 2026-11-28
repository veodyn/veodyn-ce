import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/features/generated-registry', () => ({ FEATURES: {} }))

import { renderWithProviders, resetStores, signInAsAdmin } from '@/test/utils'
import { mockQueries } from '@/lib/mock-data'
import { useMockDataStore } from '@/stores/mock-data-store'
import FeedDetailPage from './page'

afterEach(() => {
  resetStores()
  useMockDataStore.setState({ queries: mockQueries })
})

const params = Promise.resolve({ slug: 'vehicles-live' })

function seedFreshQueryResult(latestId: number) {
  useMockDataStore.setState({
    queries: mockQueries.map((q) => (q.id === 1 ? { ...q, latest_query_data_id: latestId } : q)),
  })
}

async function renderPage() {
  let result!: ReturnType<typeof renderWithProviders>
  await act(async () => {
    result = renderWithProviders(<FeedDetailPage params={params} />)
  })
  return result
}

describe('the published feed detail page', () => {
  it('reports what is serving, from the attempt record', async () => {
    await renderPage()

    expect(await screen.findByText('Serving')).toBeInTheDocument()
  })

  it('never claims mapping validity on a read', async () => {
    const feed = useMockDataStore.getState().publishedFeeds.find((f) => f.slug === 'vehicles-live')
    expect(feed?.bindingState).toBe('unknown')

    const { container } = await renderPage()

    await screen.findByText('Serving')
    expect(container.textContent).not.toContain('unknown')
  })

  it('calls a published attempt that is no longer current "Not serving", not "Failed"', async () => {
    useMockDataStore.setState({
      publishAttempts: {
        'vehicles-live': [
          {
            attemptId: 9,
            bindingRevision: 3,
            queryResultId: 700,
            decision: 'published',
            reason: '',
            findings: [],
            enabledRules: ['E003'],
            isCurrent: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    })
    await renderPage()

    expect(await screen.findByText('Not serving')).toBeInTheDocument()
    expect(screen.queryByText('Failed')).not.toBeInTheDocument()
    expect(screen.getByText('Published')).toBeInTheDocument()
  })

  it('groups a blocked attempt findings by rule and counts the occurrences', async () => {
    await renderPage()

    expect(await screen.findByText(/GTFS-rt trip_id does not exist/)).toBeInTheDocument()
    expect(screen.getAllByText(/GTFS-rt trip_id does not exist/)).toHaveLength(1)
    expect(screen.getByText(/2 occurrences/i)).toBeInTheDocument()
  })

  it('shows a failed attempt reason and no findings list', async () => {
    useMockDataStore.setState({
      publishAttempts: {
        'vehicles-live': [
          {
            attemptId: 9,
            bindingRevision: 3,
            queryResultId: 700,
            decision: 'failed',
            reason: 'no feed validator is configured for this deployment',
            findings: [],
            enabledRules: [],
            isCurrent: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    })
    await renderPage()

    expect(await screen.findByText(/no feed validator is configured/)).toBeInTheDocument()
    expect(screen.queryByText(/occurrences/i)).not.toBeInTheDocument()
  })

  it('offers publishing only to an administrator', async () => {
    seedFreshQueryResult(600)
    await renderPage()
    await screen.findByText('Serving')
    expect(screen.queryByRole('button', { name: /publish now/i })).not.toBeInTheDocument()

    resetStores()
    seedFreshQueryResult(600)
    signInAsAdmin()
    await renderPage()
    expect(await screen.findByRole('button', { name: /publish now/i })).toBeInTheDocument()
  })

  it('records an attempt when publish is pressed', async () => {
    seedFreshQueryResult(600)
    signInAsAdmin()
    const user = userEvent.setup()
    await renderPage()

    await user.click(await screen.findByRole('button', { name: /publish now/i }))

    await screen.findByText(/Serving/)
    expect(useMockDataStore.getState().publishAttempts['vehicles-live']).toHaveLength(3)
  })

  it('withholds the publish control when the query has produced nothing new', async () => {
    signInAsAdmin()
    seedFreshQueryResult(501)
    await renderPage()

    await screen.findByText('Serving')
    expect(await screen.findByText(/produced nothing new/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /publish now/i })).not.toBeInTheDocument()
  })

  it('asks for confirmation before deleting, naming what consumers lose', async () => {
    signInAsAdmin()
    const user = userEvent.setup()
    await renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete' }))

    expect(await screen.findByText(/consumers.*start getting nothing/i)).toBeInTheDocument()
    expect(screen.getByText(/indistinguishable from one that never existed/i)).toBeInTheDocument()
  })
})
