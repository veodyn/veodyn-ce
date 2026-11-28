import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { removalCopy, type LibraryKind } from '@/lib/removal'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import DashboardsPage from './dashboards/page'
import QueriesPage from './queries/page'
import { QuerySnippetsPage } from './query-snippets/query-snippets-page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))

interface LibraryPage {
  label: string
  Page: ComponentType
  kind: LibraryKind
}

const LIBRARY_PAGES: LibraryPage[] = [
  { label: '/queries', Page: QueriesPage, kind: 'query' },
  { label: '/dashboards', Page: DashboardsPage, kind: 'dashboard' },
  { label: '/query-snippets', Page: QuerySnippetsPage, kind: 'snippet' },
]

function renderPage(Page: ComponentType) {
  return renderWithProviders(
    <ConfigProvider value={{ ...toClientConfig(NEUTRAL_CONFIG), ai: { enabled: false } }}>
      <Page />
    </ConfigProvider>
  )
}

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    currentUser: buildCurrentUser({
      id: 1,
      name: 'Signed in',
      email: 'signed-in@example.com',
      permissions: ['admin', 'view_query'],
    }),
  })
})

afterEach(() => resetStores())

describe('every library list offers a way to remove what it lists', () => {
  it.each(LIBRARY_PAGES)('$label puts a row action menu on its rows', async ({ Page }) => {
    renderPage(Page)

    const menus = await screen.findAllByRole('button', { name: /^Actions for / })
    expect(menus.length).toBeGreaterThan(0)
  })

  it.each(LIBRARY_PAGES)(
    '$label names the removal after what its backend actually does',
    async ({ Page, kind }) => {
      const user = userEvent.setup()
      renderPage(Page)

      const [firstMenu] = await screen.findAllByRole('button', { name: /^Actions for / })
      await user.click(firstMenu)

      const menu = await screen.findByRole('menu')
      const { verb } = removalCopy(kind, 'anything')

      expect(within(menu).getByRole('menuitem', { name: verb })).toBeInTheDocument()
    }
  )
})
