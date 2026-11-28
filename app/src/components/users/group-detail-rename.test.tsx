import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import { Toaster } from '@/components/ui/sonner'
import { GroupDetail } from './group-detail'
import {
  GROUP_ID,
  member,
  serveGroup,
  signInAsAdmin,
  toastOfType,
  type Write,
} from './users-admin-fixtures'

const confirmSpy = vi.spyOn(window, 'confirm')

afterEach(() => {
  resetStores()
  confirmSpy.mockReset()
})

const JANE = member()

function renderDetail(onBack = vi.fn()) {
  renderWithProviders(
    <>
      <GroupDetail groupId={String(GROUP_ID)} onBack={onBack} />
      <Toaster />
    </>
  )
  return onBack
}

const saveButton = () => screen.queryByRole('button', { name: 'Save' })
const deletes = (writes: Write[]) => writes.filter((w) => w.method === 'DELETE')

describe('GroupDetail rename', () => {
  it('offers Save only once the name has actually changed, and posts the new name', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    expect(saveButton()).not.toBeInTheDocument()

    await user.clear(field)
    await user.type(field, 'Platform Team')

    const save = await screen.findByRole('button', { name: 'Save' })
    await user.click(save)

    await waitFor(() =>
      expect(writes).toContainEqual({
        method: 'POST',
        path: `/api/node/groups/${GROUP_ID}`,
        body: { name: 'Platform Team' },
      })
    )
    await waitFor(() => expect(toastOfType('success')).toHaveTextContent(/group name updated/i))
    await waitFor(() => expect(saveButton()).not.toBeInTheDocument())
  })

  it('marks the rename field required', async () => {
    signInAsAdmin()
    serveGroup({ members: [JANE] })
    renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    expect(field).toBeRequired()
    expect(field).toHaveAttribute('aria-required', 'true')
    expect(screen.getByRole('textbox', { name: 'Group name' })).toBe(field)

    const markers = Array.from(
      field.parentElement?.querySelectorAll('[data-slot="required-marker"]') ?? []
    )
    const visibleMarker = markers.find((marker) => marker.closest('label') === null)
    expect(visibleMarker).not.toBeUndefined()
  })

  it('does not offer Save for a name that is empty or only whitespace', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    await user.clear(field)
    await user.type(field, 'Platform Team')
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()

    await user.clear(field)
    await waitFor(() => expect(saveButton()).not.toBeInTheDocument())
    await user.type(field, '   ')
    expect(saveButton()).not.toBeInTheDocument()

    await user.clear(field)
    await user.type(field, '  Data Team  ')
    expect(saveButton()).not.toBeInTheDocument()
    expect(writes).toEqual([])
  })

  it('posts the trimmed name and then has nothing left to save', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    await user.clear(field)
    await user.type(field, '  Platform Team  ')
    await user.click(await screen.findByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(writes).toContainEqual({
        method: 'POST',
        path: `/api/node/groups/${GROUP_ID}`,
        body: { name: 'Platform Team' },
      })
    )
    await waitFor(() => expect(saveButton()).not.toBeInTheDocument())
  })

  it('keeps the edit and the Save button in place when the rename is refused', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    serveGroup({ members: [JANE], failRename: true })
    renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    await user.clear(field)
    await user.type(field, 'Platform Team')
    await user.click(await screen.findByRole('button', { name: 'Save' }))

    await waitFor(() => expect(toastOfType('error')).toHaveTextContent(/failed to update group/i))
    expect(field).toHaveValue('Platform Team')
    expect(saveButton()).toBeInTheDocument()
  })
})

describe('GroupDetail delete', () => {
  it('asks in an in-app dialog, and sends nothing when it is cancelled', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    const onBack = renderDetail()

    await user.click(await screen.findByRole('button', { name: /delete group/i }))

    expect(confirmSpy).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/data team/i)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(deletes(writes)).toEqual([])
    expect(onBack).not.toHaveBeenCalled()
    expect(screen.getByRole('tab', { name: 'Members (1)' })).toBeInTheDocument()
  })

  it('deletes the group and returns to the list once the confirmation is accepted', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    const onBack = renderDetail()

    await user.click(await screen.findByRole('button', { name: /delete group/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(deletes(writes)).toEqual([
        { method: 'DELETE', path: `/api/node/groups/${GROUP_ID}`, body: null },
      ])
    )
    await waitFor(() => expect(toastOfType('success')).toHaveTextContent(/"Data Team" deleted/i))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('names the saved group in the confirmation, not an unsaved edit in the field', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    const { writes } = serveGroup({ members: [JANE] })
    const onBack = renderDetail()

    const field = await screen.findByDisplayValue('Data Team')
    await user.clear(field)
    await user.type(field, 'Platform Team')
    expect(writes).toEqual([])

    await user.click(screen.getByRole('button', { name: /delete group/i }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Delete group "Data Team"?')
    expect(dialog).toHaveTextContent('This cannot be undone.')
    expect(dialog).not.toHaveTextContent(/platform team/i)
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(toastOfType('success')).toHaveTextContent(/"Data Team" deleted/i))
    expect(toastOfType('success')).not.toHaveTextContent(/platform team/i)
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('stays on the group when the delete is refused', async () => {
    const user = userEvent.setup()
    signInAsAdmin()
    serveGroup({ members: [JANE], failDelete: true })
    const onBack = renderDetail()

    await user.click(await screen.findByRole('button', { name: /delete group/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(toastOfType('error')).toHaveTextContent(/failed to delete group/i))
    expect(onBack).not.toHaveBeenCalled()
    expect(screen.getByRole('tab', { name: 'Members (1)' })).toBeInTheDocument()
  })
})
