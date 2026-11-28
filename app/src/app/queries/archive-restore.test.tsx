import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { mockQueries } from '@/lib/mock-data'
import { server } from '@/test/msw/server'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import QueriesPage from '@/app/queries/page'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('tab=archive'),
}))

const toastError = vi.fn()
const toastSuccess = vi.fn()
vi.mock('@/components/shared/toast-provider', async () => {
  const actual = await vi.importActual<typeof import('@/components/shared/toast-provider')>(
    '@/components/shared/toast-provider'
  )
  return { ...actual, useToast: () => ({ error: toastError, success: toastSuccess }) }
})

const AUTHOR = { id: 501, name: 'Dana Author', email: 'dana@example.com' }
const STRANGER_ID = 502
const ADMIN_ID = 503

const archived = {
  ...mockQueries[0],
  id: 42,
  name: 'Old Summary',
  is_archived: true,
  can_edit: true,
  user: AUTHOR,
}

function signIn(id: number, isAdmin: boolean) {
  useAuthStore.setState({
    isAuthenticated: true,
    currentUser: buildCurrentUser({
      id,
      name: `User ${id}`,
      email: `user-${id}@example.com`,
      permissions: isAdmin ? ['admin', 'view_query'] : ['view_query'],
    }),
  })
}

const signInAsAuthor = () => signIn(AUTHOR.id, false)
const signInAsStranger = () => signIn(STRANGER_ID, false)
const signInAsAdmin = () => signIn(ADMIN_ID, true)

function renderQueriesPage(): RenderResult {
  return renderWithProviders(
    <ConfigProvider value={{ ...toClientConfig(NEUTRAL_CONFIG), ai: { enabled: false } }}>
      <QueriesPage />
    </ConfigProvider>
  )
}

beforeEach(() => {
  toastError.mockClear()
  toastSuccess.mockClear()
  signInAsAuthor()
  server.use(
    http.get('/api/node/queries/archive', () =>
      HttpResponse.json({ count: 1, page: 1, page_size: 25, results: [archived] })
    ),
    http.get('/api/node/queries', () =>
      HttpResponse.json({ count: 0, page: 1, page_size: 25, results: [] })
    )
  )
})

afterEach(() => resetStores())

async function openRestore(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Actions for Old Summary' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Restore' }))
}

const kebab = () => screen.queryByRole('button', { name: 'Actions for Old Summary' })

describe('archived queries', () => {
  it('restores an archived query by clearing is_archived', async () => {
    const user = userEvent.setup()
    let body: unknown
    server.use(
      http.post('/api/node/queries/42', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...archived, is_archived: false })
      })
    )

    renderQueriesPage()

    await openRestore(user)

    await waitFor(() => expect(body).toEqual({ is_archived: false }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled())
  })

  it('reports a refused restore rather than appearing to succeed', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('/api/node/queries/42', () =>
        HttpResponse.json({ message: 'Forbidden' }, { status: 403 })
      )
    )

    renderQueriesPage()
    await openRestore(user)

    await waitFor(() => expect(toastError).toHaveBeenCalled())
    expect(toastSuccess).not.toHaveBeenCalled()
  })
})

describe('who is offered the restore', () => {
  it('offers it to the author, who is not an admin', async () => {
    renderQueriesPage()

    expect(await screen.findByText('Old Summary')).toBeInTheDocument()
    expect(kebab()).toBeInTheDocument()
  })

  it('offers nothing to someone who did not write it', async () => {
    signInAsStranger()
    server.use(
      http.get('/api/node/queries/archive', () =>
        HttpResponse.json({
          count: 1,
          page: 1,
          page_size: 25,
          results: [{ ...archived, can_edit: true }],
        })
      )
    )

    renderQueriesPage()

    expect(await screen.findByText('Old Summary')).toBeInTheDocument()
    expect(kebab()).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Restore' })).not.toBeInTheDocument()
  })

  it('offers it to an admin who did not write it', async () => {
    signInAsAdmin()
    server.use(
      http.get('/api/node/queries/archive', () =>
        HttpResponse.json({
          count: 1,
          page: 1,
          page_size: 25,
          results: [{ ...archived, can_edit: false }],
        })
      )
    )

    renderQueriesPage()

    expect(await screen.findByText('Old Summary')).toBeInTheDocument()
    expect(kebab()).toBeInTheDocument()
  })
})
