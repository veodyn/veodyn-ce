import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'
import { renderWithProviders, resetStores } from '@/test/utils'
import { GroupMembers } from './group-members'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

afterEach(() => resetStores())

describe('GroupMembers', () => {
  it('exposes member search results as a listbox of options', async () => {
    const user = userEvent.setup()

    server.use(
      http.get('/api/node/users', () =>
        HttpResponse.json({
          count: 1,
          results: [{ id: 42, name: 'Ada Lovelace', email: 'ada@example.com' }],
        })
      )
    )

    renderWithProviders(
      <GroupMembers
        isAdmin
        isBuiltin={false}
        currentUserId={99}
        members={[]}
        onAddMember={vi.fn()}
        onRemoveMember={vi.fn()}
      />
    )

    await user.type(screen.getByRole('combobox'), 'ann')

    const options = await screen.findAllByRole('option')
    expect(options.length).toBeGreaterThan(0)
  })

  it('clears the search and removes the result row after a successful add', async () => {
    const user = userEvent.setup()
    const onAddMember = vi.fn().mockResolvedValue(undefined)

    server.use(
      http.get('/api/node/users', () =>
        HttpResponse.json({
          count: 1,
          results: [{ id: 42, name: 'Ada Lovelace', email: 'ada@example.com' }],
        })
      )
    )

    renderWithProviders(
      <GroupMembers
        isAdmin
        isBuiltin={false}
        currentUserId={99}
        members={[]}
        onAddMember={onAddMember}
        onRemoveMember={vi.fn()}
      />
    )

    const input = screen.getByPlaceholderText('Search users to add...')
    await user.type(input, 'Ada')

    const resultOption = await screen.findByRole('option', { name: /ada lovelace/i })
    await user.click(resultOption)

    expect(onAddMember).toHaveBeenCalledWith(42)
    await waitFor(() => expect(input).toHaveValue(''))
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: /ada lovelace/i })).not.toBeInTheDocument()
    )
  })

  it('adds the highlighted member with the keyboard alone', async () => {
    const user = userEvent.setup()
    const onAddMember = vi.fn().mockResolvedValue(undefined)

    server.use(
      http.get('/api/node/users', () =>
        HttpResponse.json({
          count: 1,
          results: [{ id: 42, name: 'Ada Lovelace', email: 'ada@example.com' }],
        })
      )
    )

    renderWithProviders(
      <GroupMembers
        isAdmin
        isBuiltin={false}
        currentUserId={99}
        members={[]}
        onAddMember={onAddMember}
        onRemoveMember={vi.fn()}
      />
    )

    const input = screen.getByPlaceholderText('Search users to add...')
    await user.type(input, 'Ada')

    await screen.findByRole('option', { name: /ada lovelace/i })
    expect(input).toHaveFocus()

    await user.keyboard('{Enter}')

    expect(onAddMember).toHaveBeenCalledWith(42)
  })

  it('keeps the search text and result row when the add fails', async () => {
    const user = userEvent.setup()
    const onAddMember = vi.fn().mockRejectedValue(new Error('Failed to add member'))

    server.use(
      http.get('/api/node/users', () =>
        HttpResponse.json({
          count: 1,
          results: [{ id: 42, name: 'Ada Lovelace', email: 'ada@example.com' }],
        })
      )
    )

    renderWithProviders(
      <GroupMembers
        isAdmin
        isBuiltin={false}
        currentUserId={99}
        members={[]}
        onAddMember={onAddMember}
        onRemoveMember={vi.fn()}
      />
    )

    const input = screen.getByPlaceholderText('Search users to add...')
    await user.type(input, 'Ada')

    const resultOption = await screen.findByRole('option', { name: /ada lovelace/i })
    await user.click(resultOption)

    await waitFor(() => expect(onAddMember).toHaveBeenCalledWith(42))

    expect(input).toHaveValue('Ada')
    expect(screen.getByRole('option', { name: /ada lovelace/i })).toBeInTheDocument()
  })
})
