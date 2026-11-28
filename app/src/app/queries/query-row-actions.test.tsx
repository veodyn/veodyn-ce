import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { mockQueries, type MockQuery } from '@/lib/mock-data'
import { server } from '@/test/msw/server'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import QueriesPage from '@/app/queries/page'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

const nav = vi.hoisted(() => ({ tab: 'all' }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(`tab=${nav.tab}`),
}))

vi.mock('@/components/shared/toast-provider', async () => {
  const actual = await vi.importActual<typeof import('@/components/shared/toast-provider')>(
    '@/components/shared/toast-provider'
  )
  return { ...actual, useToast: () => ({ error: vi.fn(), success: vi.fn() }) }
})

const AUTHOR = { id: 501, name: 'Dana Author', email: 'dana@example.com' }
const STRANGER_ID = 502
const ADMIN_ID = 503

const base = { ...mockQueries[0], id: 7, name: 'Weekly revenue', can_edit: true, user: AUTHOR }

let archived: number[] = []
let listed: MockQuery = { ...base }

function page(results: unknown[]) {
  return { count: results.length, page: 1, page_size: 25, results }
}

function withoutCanEdit(query: MockQuery): Record<string, unknown> {
  const row: Record<string, unknown> = { ...query }
  delete row.can_edit
  return row
}

function renderQueriesPage(): RenderResult {
  return renderWithProviders(
    <ConfigProvider value={{ ...toClientConfig(NEUTRAL_CONFIG), ai: { enabled: false } }}>
      <QueriesPage />
    </ConfigProvider>
  )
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

const kebab = () => screen.findByRole('button', { name: 'Actions for Weekly revenue' })
const noKebab = () =>
  expect(screen.queryByRole('button', { name: 'Actions for Weekly revenue' })).not.toBeInTheDocument()

beforeEach(() => {
  nav.tab = 'all'
  archived = []
  listed = { ...base }
  server.use(
    http.get('/api/node/queries', () => HttpResponse.json(page(nav.tab === 'all' ? [listed] : []))),
    http.get('/api/node/queries/archive', () =>
      HttpResponse.json(page(nav.tab === 'archive' ? [listed] : []))
    ),
    http.delete('/api/node/queries/7', () => {
      archived.push(7)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post('/api/node/queries/7', () => HttpResponse.json({ ...listed, is_archived: false }))
  )
})

afterEach(() => resetStores())

describe('who is offered the query row action', () => {
  it('offers nothing to someone who did not write it', async () => {
    signInAsStranger()
    listed = { ...base, can_edit: true }

    renderQueriesPage()

    expect(await screen.findByText('Weekly revenue')).toBeInTheDocument()
    noKebab()
  })

  it('offers Archive to the author, who is not an admin', async () => {
    signInAsAuthor()
    server.use(
      http.get('/api/node/queries', () => HttpResponse.json(page([withoutCanEdit(base)])))
    )
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())

    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'data-variant',
      'destructive'
    )
  })

  it('offers Archive to an admin who did not write it', async () => {
    signInAsAdmin()
    listed = { ...base, can_edit: false }
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())

    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toBeInTheDocument()
  })
})

describe('archiving a query from the list', () => {
  it('sends nothing until the confirmation is accepted', async () => {
    signInAsAuthor()
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(archived).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Archive' }))

    await waitFor(() => expect(archived).toEqual([7]))
  })

  it('sends nothing when the confirmation is dismissed', async () => {
    signInAsAuthor()
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(archived).toEqual([])
  })

  it('says that the alerts and the widgets do not come back', async () => {
    signInAsAuthor()
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(/alerts/i)
    expect(dialog).toHaveTextContent(/widgets/i)
    expect(dialog).toHaveTextContent(/Weekly revenue/)
  })
})

describe('the Archive tab', () => {
  it('offers Restore, and offers it as an ordinary action rather than a destructive one', async () => {
    nav.tab = 'archive'
    signInAsAuthor()
    listed = { ...base, is_archived: true }
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())

    const restore = await screen.findByRole('menuitem', { name: 'Restore' })
    expect(restore).toHaveAttribute('data-variant', 'default')
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument()
  })

  it('is the only tab that offers it', async () => {
    signInAsAuthor()
    const user = userEvent.setup()

    renderQueriesPage()
    await user.click(await kebab())

    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Restore' })).not.toBeInTheDocument()
  })
})
