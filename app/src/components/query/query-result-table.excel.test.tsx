import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryResultData } from '@/lib/mock-data'
import { buildCurrentUser } from '@/stores/auth-identity'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import { useAppResultDownloads } from '@/components/viz-app-context'
import { QueryResultTable } from '@veodyn/viz/components/query/query-result-table'

function SavedQueryTable({ queryId }: { queryId?: number }) {
  return <QueryResultTable data={DATA} downloads={useAppResultDownloads(queryId)} />
}

beforeEach(() => {
  resetStores()
  useAuthStore.setState({
    isAuthenticated: true,
    currentUser: buildCurrentUser({
      id: 1,
      name: 'Analyst',
      email: 'analyst@example.com',
      permissions: ['view_query'],
    }),
  })
})

const DATA: QueryResultData = {
  columns: [{ name: 'route', friendly_name: 'route', type: 'string' }],
  rows: [{ route: '12' }],
}

async function openDownloads(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Download/ }))
}

describe('the download menu', () => {
  it('offers Excel for a saved query, pointed at the backend that makes it', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SavedQueryTable queryId={8} />)

    await openDownloads(user)

    expect(await screen.findByRole('menuitem', { name: /Excel/ })).toHaveAttribute(
      'href',
      '/api/node/queries/8/results.xlsx'
    )
  })

  it('offers only the client-side formats without a saved query', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SavedQueryTable />)

    await openDownloads(user)

    expect(await screen.findByText('CSV')).toBeInTheDocument()
    expect(screen.queryByText(/Excel/)).not.toBeInTheDocument()
  })

  it('still offers CSV and TSV', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SavedQueryTable queryId={8} />)

    await openDownloads(user)

    expect(await screen.findByText('CSV')).toBeInTheDocument()
    expect(screen.getByText('TSV')).toBeInTheDocument()
  })
})
