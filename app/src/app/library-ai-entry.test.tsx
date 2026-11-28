import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { renderWithProviders, resetStores } from '@/test/utils'
import DashboardsPage from './dashboards/page'
import QueriesPage from './queries/page'
import { QuerySnippetsPage } from './query-snippets/query-snippets-page'

vi.stubEnv('NEXT_PUBLIC_REDASH_URL', 'http://redash.test')

const createThread = vi.hoisted(() => vi.fn())
const push = vi.hoisted(() => vi.fn())
vi.mock('@/services/ai/chat-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/ai/chat-client')>()),
  createThread,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(''),
}))

interface LibraryPage {
  label: string
  Page: ComponentType
  manual: RegExp
  newKind: 'query' | 'dashboard' | 'snippet'
}

const LIBRARY_PAGES: LibraryPage[] = [
  { label: '/queries', Page: QueriesPage, manual: /new query/i, newKind: 'query' },
  {
    label: '/dashboards',
    Page: DashboardsPage,
    manual: /new dashboard/i,
    newKind: 'dashboard',
  },
  {
    label: '/query-snippets',
    Page: QuerySnippetsPage,
    manual: /new snippet/i,
    newKind: 'snippet',
  },
]

function renderPage(Page: ComponentType, aiEnabled: boolean) {
  return renderWithProviders(
    <ConfigProvider value={{ ...toClientConfig(NEUTRAL_CONFIG), ai: { enabled: aiEnabled } }}>
      <Page />
    </ConfigProvider>
  )
}

afterEach(() => resetStores())

describe('the Create-with-AI entry point on the library pages', () => {
  it.each(LIBRARY_PAGES)(
    '$label offers no AI affordance at all when AI is off, and keeps its manual button',
    async ({ Page, manual }) => {
      renderPage(Page, false)

      expect(await screen.findByRole('button', { name: manual })).toBeInTheDocument()

      expect(screen.queryByRole('button', { name: 'Create with AI' })).not.toBeInTheDocument()
      expect(screen.queryByText(/create with ai/i)).not.toBeInTheDocument()
    }
  )

  it.each(LIBRARY_PAGES)(
    '$label puts Create with AI before its manual button and starts a chat about a new object of its own kind',
    async ({ Page, manual, newKind }) => {
      const user = userEvent.setup()
      renderPage(Page, true)

      const manualButton = await screen.findByRole('button', { name: manual })
      const aiButton = screen.getByRole('button', { name: 'Create with AI' })

      expect(aiButton.compareDocumentPosition(manualButton)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      )

      await user.click(aiButton)
      await waitFor(() => expect(push).toHaveBeenCalledWith(`/chat?about=new&newKind=${newKind}`))
      expect(createThread).not.toHaveBeenCalled()
    }
  )
})
