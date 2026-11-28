import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockQuerySnippets } from '@/lib/mock-data'
import { useAuthStore, type CurrentUser } from '@/stores/auth-store'
import { useMockDataStore } from '@/stores/mock-data-store'
import { renderWithProviders, resetStores } from '@/test/utils'
import { QuerySnippetsPage } from './query-snippets-page'

const MINE = 'last7d'
const THEIRS = 'paginate'

beforeEach(() => {
  useMockDataStore.setState({ querySnippets: mockQuerySnippets })
})

afterEach(() => resetStores())

function signIn(id: number, isAdmin = false) {
  useAuthStore.setState({
    currentUser: { id, name: 'Tester', isAdmin } as CurrentUser,
  })
}

const stored = (trigger: string) =>
  useMockDataStore.getState().querySnippets.some((s) => s.trigger === trigger)

describe('QuerySnippetsPage', () => {
  it('associates the new snippet fields with their labels', async () => {
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(screen.getByRole('button', { name: /new snippet/i }))

    expect(screen.getByRole('textbox', { name: 'Trigger' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^description$/i)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Snippet' })).toBeInTheDocument()
  })

  it('creates a snippet from the labelled fields', async () => {
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(screen.getByRole('button', { name: /new snippet/i }))
    await user.type(screen.getByRole('textbox', { name: 'Trigger' }), 'last90d')
    await user.type(screen.getByRole('textbox', { name: 'Snippet' }), "date >= now() - interval '90 days'")
    await user.click(screen.getByRole('button', { name: /^create$/i }))

    expect(await screen.findByText('last90d')).toBeInTheDocument()
  })
})

describe('submitting the new snippet form', () => {
  it('keeps Create enabled and flags every empty required field, focusing the first', async () => {
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(screen.getByRole('button', { name: /new snippet/i }))
    expect(screen.getByRole('button', { name: /^create$/i })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /^create$/i }))

    const trigger = screen.getByRole('textbox', { name: 'Trigger' })
    const snippet = screen.getByRole('textbox', { name: 'Snippet' })
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
    expect(trigger).toHaveAccessibleDescription('Give the snippet a trigger.')
    expect(trigger).toHaveFocus()
    expect(snippet).toHaveAttribute('aria-invalid', 'true')
    expect(snippet).toHaveAccessibleDescription('Enter the snippet text.')

    await user.type(trigger, 'x')

    expect(trigger).not.toHaveAttribute('aria-invalid')
    expect(snippet).toHaveAttribute('aria-invalid', 'true')
  })

  it('creates the snippet when Enter is pressed in a single-line field', async () => {
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(screen.getByRole('button', { name: /new snippet/i }))
    await user.type(screen.getByRole('textbox', { name: 'Snippet' }), 'select 1')
    await user.type(screen.getByRole('textbox', { name: 'Trigger' }), 'one{Enter}')

    expect(await screen.findByText('one')).toBeInTheDocument()
  })
})

describe('who is offered the snippet delete', () => {
  it('offers nothing on a snippet written by someone else', async () => {
    signIn(2)
    renderWithProviders(<QuerySnippetsPage />)

    expect(await screen.findByText(MINE)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Actions for ${MINE}` })
    ).not.toBeInTheDocument()
  })

  it('offers Delete on a snippet this person wrote', async () => {
    signIn(1)
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(await screen.findByRole('button', { name: `Actions for ${MINE}` }))

    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toHaveAttribute(
      'data-variant',
      'destructive'
    )
  })

  it('offers Delete to an admin who wrote none of them', async () => {
    signIn(99, true)
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(await screen.findByRole('button', { name: `Actions for ${THEIRS}` }))

    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toBeInTheDocument()
  })
})

describe('deleting a snippet', () => {
  it('deletes nothing until the confirmation is accepted', async () => {
    signIn(1)
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(await screen.findByRole('button', { name: `Actions for ${MINE}` }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(MINE)
    expect(dialog).toHaveTextContent(/cannot be undone/i)
    expect(stored(MINE)).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(stored(MINE)).toBe(false))
  })

  it('deletes nothing when the confirmation is dismissed', async () => {
    signIn(1)
    const user = userEvent.setup()
    renderWithProviders(<QuerySnippetsPage />)

    await user.click(await screen.findByRole('button', { name: `Actions for ${MINE}` }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(stored(MINE)).toBe(true)
  })
})
