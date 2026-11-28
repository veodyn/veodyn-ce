import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockDashboards, type MockDashboard } from '@/lib/mock-data'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { useMockDataStore } from '@/stores/mock-data-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import DashboardViewPage from '@/app/dashboards/[dashboardId]/page'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const DASHBOARD_ID = 8181
const NAME = 'Transit Overview'

const AUTHOR = { id: 501, name: 'Dana Author', email: 'dana@example.com' }
const STRANGER_ID = 502
const ADMIN_ID = 503

function seedDashboard(overrides: Partial<MockDashboard> = {}) {
  const dashboard: MockDashboard = {
    ...mockDashboards[0],
    id: DASHBOARD_ID,
    name: NAME,
    can_edit: true,
    is_archived: false,
    user: AUTHOR,
    widgets: [],
    tags: [],
    ...overrides,
  }
  useMockDataStore.setState({ dashboards: [dashboard] })
}

function storedArchived(): boolean | undefined {
  return useMockDataStore.getState().dashboards.find((d) => d.id === DASHBOARD_ID)?.is_archived
}

function signIn(id: number, isAdmin: boolean) {
  useAuthStore.setState({
    isAuthenticated: true,
    isLoading: false,
    currentUser: buildCurrentUser({
      id,
      name: `User ${id}`,
      email: `user-${id}@example.com`,
      permissions: isAdmin ? ['admin', 'list_dashboards'] : ['list_dashboards', 'edit_dashboard'],
    }),
  })
}

const signInAsAuthor = () => signIn(AUTHOR.id, false)
const signInAsStranger = () => signIn(STRANGER_ID, false)
const signInAsAdmin = () => signIn(ADMIN_ID, true)

async function renderPage() {
  await act(async () => {
    renderWithProviders(
      <DashboardViewPage params={Promise.resolve({ dashboardId: String(DASHBOARD_ID) })} />
    )
  })
}

const menuName = `Actions for ${NAME}`

beforeEach(() => {
  push.mockClear()
  resetStores()
  signInAsAuthor()
})

afterEach(() => {
  resetStores()
  useMockDataStore.setState({ dashboards: mockDashboards })
})

describe('archiving a dashboard from its detail page', () => {
  it('archives only once the confirmation is accepted', async () => {
    const user = userEvent.setup()
    seedDashboard()
    await renderPage()

    await user.click(await screen.findByRole('button', { name: menuName }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))

    expect(storedArchived()).toBe(false)
    expect(push).not.toHaveBeenCalled()

    expect(await screen.findByText(`Archive "${NAME}"?`)).toBeInTheDocument()
    expect(screen.getByText(/restore it from the Archive tab/i)).toBeInTheDocument()

    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Archive' }))
    })

    expect(storedArchived()).toBe(true)
  })

  it('leaves for the list once the dashboard is archived', async () => {
    const user = userEvent.setup()
    seedDashboard()
    await renderPage()

    await user.click(await screen.findByRole('button', { name: menuName }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Archive' }))
    })

    expect(push).toHaveBeenCalledWith('/dashboards')
  })

  it('offers nothing for a dashboard this person did not create', async () => {
    signInAsStranger()
    seedDashboard({ can_edit: true })
    await renderPage()

    expect(await screen.findByRole('button', { name: /^Edit$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: menuName })).not.toBeInTheDocument()
  })

  it('offers the action to an admin who did not create it', async () => {
    signInAsAdmin()
    seedDashboard({ can_edit: false })
    await renderPage()

    expect(await screen.findByRole('button', { name: menuName })).toBeInTheDocument()
  })
})
