import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { mockQueries, type MockQuery } from '@/lib/mock-data'
import { useAuthStore } from '@/stores/auth-store'
import { useMockDataStore } from '@/stores/mock-data-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import QueryViewPage from '@/app/queries/[queryId]/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const QUERY_ID = 4242
const DAY_MS = 24 * 60 * 60 * 1000
const EDITED_AT = new Date(Date.now() - 4 * DAY_MS).toISOString()
const RETRIEVED_AT = new Date(Date.now() - 10 * DAY_MS).toISOString()

function seedQuery(overrides: Partial<MockQuery> = {}) {
  const query: MockQuery = {
    ...mockQueries[0],
    id: QUERY_ID,
    name: 'Platform Dwell Time',
    updated_at: EDITED_AT,
    retrieved_at: RETRIEVED_AT,
    latest_query_data_id: null,
    schedule: null,
    tags: [],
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

describe('the ages on a query detail page', () => {
  it('names both of them, so neither can be read as the other', async () => {
    seedQuery()
    await renderPage()

    expect(await screen.findByText(/Last result/)).toBeVisible()
    expect(screen.getByText(/Query edited/)).toBeVisible()
    expect(screen.queryByText(/^Updated/)).toBeNull()
  })

  it('reports the result age from the same field /schedules calls Last Result', async () => {
    seedQuery()
    await renderPage()

    const lastResult = (await screen.findByText(/Last result/)).textContent ?? ''
    const edited = screen.getByText(/Query edited/).textContent ?? ''
    expect(lastResult).not.toEqual(edited)
    expect(lastResult).toMatch(/days? ago/)
  })

  it('says nothing about a result for a query that has never run', async () => {
    seedQuery({ retrieved_at: null as unknown as string })
    await renderPage()

    expect(await screen.findByText(/Query edited/)).toBeVisible()
    expect(screen.queryByText(/Last result/)).toBeNull()
  })
})
