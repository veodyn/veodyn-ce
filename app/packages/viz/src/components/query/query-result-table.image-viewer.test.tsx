import { describe, expect, it } from 'vitest'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import userEvent from '@testing-library/user-event'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashTableColumnOptions } from '../../services/redash/visualization-options'
import { QueryResultTable } from './query-result-table'

function render(ui: ReactElement) {
  return rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
}

const DATA: QueryResultData = {
  columns: [
    { name: 'captured_at', friendly_name: 'captured_at', type: 'string' },
    { name: 'capture_id', friendly_name: 'capture_id', type: 'string' },
  ],
  rows: [
    { captured_at: '09:00', capture_id: 'a' },
    { captured_at: '10:00', capture_id: 'b' },
    { captured_at: '11:00', capture_id: null },
    { captured_at: '12:00', capture_id: 'c' },
  ],
}

const COLUMNS = [
  {
    name: 'capture_id',
    displayAs: 'image',
    imageUrlTemplate: '/shots/{{ @ }}.png',
    imageTitleTemplate: 'Capture at {{ captured_at }}',
    imageWidth: '240',
  },
] as unknown as RedashTableColumnOptions[]

function enlarged() {
  return within(screen.getByRole('dialog')).getByRole('img')
}

describe('enlarging an image column', () => {
  it('opens the clicked image large, with its title and position', async () => {
    const user = userEvent.setup()
    render(<QueryResultTable data={DATA} columns={COLUMNS} />)

    await user.click(screen.getByRole('button', { name: 'Enlarge Capture at 10:00' }))

    expect(enlarged()).toHaveAttribute('src', '/shots/b.png')
    expect(within(screen.getByRole('dialog')).getByText('Capture at 10:00')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByText('2 of 3')).toBeInTheDocument()
  })

  it('steps through the column with the arrow keys, skipping rows without an image', async () => {
    const user = userEvent.setup()
    render(<QueryResultTable data={DATA} columns={COLUMNS} />)

    await user.click(screen.getByRole('button', { name: 'Enlarge Capture at 10:00' }))
    await user.keyboard('{ArrowRight}')

    expect(enlarged()).toHaveAttribute('src', '/shots/c.png')
    expect(within(screen.getByRole('dialog')).getByText('3 of 3')).toBeInTheDocument()

    await user.keyboard('{ArrowLeft}{ArrowLeft}')

    expect(enlarged()).toHaveAttribute('src', '/shots/a.png')
  })

  it('steps with the previous and next buttons, which stop at either end', async () => {
    const user = userEvent.setup()
    render(<QueryResultTable data={DATA} columns={COLUMNS} />)

    await user.click(screen.getByRole('button', { name: 'Enlarge Capture at 09:00' }))
    const dialog = within(screen.getByRole('dialog'))

    expect(dialog.getByRole('button', { name: 'Previous image' })).toBeDisabled()

    await user.click(dialog.getByRole('button', { name: 'Next image' }))
    await user.click(dialog.getByRole('button', { name: 'Next image' }))

    expect(enlarged()).toHaveAttribute('src', '/shots/c.png')
    expect(dialog.getByRole('button', { name: 'Next image' })).toBeDisabled()
  })

  it('follows the table sort order', async () => {
    const user = userEvent.setup()
    render(<QueryResultTable data={DATA} columns={COLUMNS} />)

    await user.click(screen.getByRole('columnheader', { name: /captured_at/ }))
    await user.click(screen.getByRole('columnheader', { name: /captured_at/ }))
    await user.click(screen.getByRole('button', { name: 'Enlarge Capture at 12:00' }))

    expect(within(screen.getByRole('dialog')).getByText('1 of 3')).toBeInTheDocument()

    await user.keyboard('{ArrowRight}')

    expect(enlarged()).toHaveAttribute('src', '/shots/b.png')
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    render(<QueryResultTable data={DATA} columns={COLUMNS} />)

    await user.click(screen.getByRole('button', { name: 'Enlarge Capture at 10:00' }))
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
