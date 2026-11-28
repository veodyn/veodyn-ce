import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { Toaster } from '@/components/ui/sonner'
import { GroupDetail } from './group-detail'
import {
  GROUP_ID,
  dataSource,
  member,
  serveGroup,
  signInAsAdmin,
  signInAsMember,
  toastOfType,
} from './users-admin-fixtures'

afterEach(() => resetStores())

const JANE = member({ id: 2, name: 'Jane Analyst', email: 'jane@example.com' })
const ROOT = member({ id: 1, name: 'Root Admin', email: 'root@example.com' })

function renderDetail(onBack = vi.fn()) {
  renderWithProviders(
    <>
      <GroupDetail groupId={String(GROUP_ID)} onBack={onBack} />
      <Toaster />
    </>
  )
  return onBack
}

describe('GroupDetail permission surface', () => {
  it('renders the group name and the counts behind each tab', async () => {
    signInAsAdmin()
    serveGroup({ members: [JANE, ROOT], dataSources: [dataSource()] })
    renderDetail()

    expect(await screen.findByDisplayValue('Data Team')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Members (2)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Data Sources (1)' })).toBeInTheDocument()
    expect(screen.getByText('Jane Analyst')).toBeInTheDocument()
    expect(screen.getByText('Root Admin')).toBeInTheDocument()
  })

  it('shows a normal member the roster and none of the controls that change it', async () => {
    signInAsMember()
    serveGroup({ members: [JANE] })
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Data Team' })).toBeInTheDocument()
    expect(screen.getByText('Jane Analyst')).toBeInTheDocument()

    expect(screen.queryByDisplayValue('Data Team')).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Search users to add...')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete group/i })).not.toBeInTheDocument()
  })

  it('refuses an admin the rename field and the delete button on a built-in group', async () => {
    signInAsAdmin()
    serveGroup({ group: { name: 'admin', type: 'builtin' }, members: [JANE] })
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'admin' })).toBeInTheDocument()
    expect(screen.getByText('built-in')).toBeInTheDocument()

    expect(screen.getByPlaceholderText('Search users to add...')).toBeInTheDocument()

    expect(screen.queryByDisplayValue('admin')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete group/i })).not.toBeInTheDocument()
  })

  it('lets an admin remove another member of a built-in group but not themself', async () => {
    signInAsAdmin(ROOT.id)
    serveGroup({ group: { name: 'admin', type: 'builtin' }, members: [ROOT, JANE] })
    renderDetail()

    expect(await screen.findByText('Root Admin')).toBeInTheDocument()
    expect(screen.getByText('Jane Analyst')).toBeInTheDocument()

    const removes = screen.getAllByRole('button', { name: 'Remove' })
    expect(removes).toHaveLength(1)
    expect(removes[0].parentElement).toHaveTextContent('Jane Analyst')
    expect(removes[0].parentElement).not.toHaveTextContent('Root Admin')
  })

  it('offers an admin the delete button on a regular group', async () => {
    signInAsAdmin()
    serveGroup({ members: [JANE] })
    renderDetail()

    expect(await screen.findByDisplayValue('Data Team')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /delete group/i })).toBeInTheDocument()
    expect(screen.queryByText('built-in')).not.toBeInTheDocument()
  })

  it('surfaces a failed load as an error rather than as a group that is not there', async () => {
    signInAsAdmin()
    serveGroup({ failLoad: true })
    renderDetail()

    await waitFor(() => expect(toastOfType('error')).toHaveTextContent(/failed to load group/i))
    expect(await screen.findByText(/failed to load this group/i)).toBeInTheDocument()
    expect(screen.queryByText('Group not found.')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /members/i })).not.toBeInTheDocument()
  })

  it('reports a group that really is gone as missing, with no failure message', async () => {
    signInAsAdmin()
    serveGroup({ notFound: true })
    renderDetail()

    expect(await screen.findByText('Group not found.')).toBeInTheDocument()
    expect(screen.queryByText(/failed to load/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /members/i })).not.toBeInTheDocument()
  })
})
