import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import { Button } from '@/components/ui/button'
import { ItemsTable, type Column } from './items-table'

afterEach(() => resetStores())

interface ItemFixture {
  id: number
  name: string
  runtime?: number | null
}

const items: ItemFixture[] = [
  { id: 1, name: 'Beta', runtime: 2 },
  { id: 2, name: 'Alpha', runtime: null },
  { id: 3, name: 'Gamma', runtime: 10 },
]

const columns: Column<ItemFixture>[] = [
  { key: 'name', title: 'Name', sortValue: (item) => item.name, render: (item) => item.name },
  {
    key: 'runtime',
    title: 'Runtime',
    sortValue: (item) => item.runtime,
    render: (item) => String(item.runtime ?? '-'),
  },
  { key: 'id', title: 'Id', render: (item) => String(item.id) },
]

function rowNames(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('td')?.textContent ?? '')
}

describe('ItemsTable', () => {
  it('leaves the caller order alone until a header is used', () => {
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta')
  })

  it('actually reorders the rows, both ways', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    await user.click(screen.getByRole('button', { name: /name/i }))
    expect(rowNames()).toEqual(['Alpha', 'Beta', 'Gamma'])

    await user.click(screen.getByRole('button', { name: /name/i }))
    expect(rowNames()).toEqual(['Gamma', 'Beta', 'Alpha'])
  })

  it('compares numbers as numbers', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    await user.click(screen.getByRole('button', { name: /runtime/i }))

    expect(rowNames()).toEqual(['Beta', 'Gamma', 'Alpha'])
  })

  it('keeps rows with no value at the bottom in both directions', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    await user.click(screen.getByRole('button', { name: /runtime/i }))
    expect(rowNames().at(-1)).toBe('Alpha')

    await user.click(screen.getByRole('button', { name: /runtime/i }))
    expect(rowNames().at(-1)).toBe('Alpha')
  })

  it('reports the sort state to assistive technology', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    const nameHeader = screen.getByRole('columnheader', { name: /name/i })
    expect(nameHeader).toHaveAttribute('aria-sort', 'none')

    await user.click(screen.getByRole('button', { name: /name/i }))
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending')

    await user.click(screen.getByRole('button', { name: /name/i }))
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending')
  })

  it('gives a column with nothing to sort on no control and no sort state', () => {
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    const idHeader = screen.getByRole('columnheader', { name: 'Id' })
    expect(idHeader).not.toHaveAttribute('aria-sort')
    expect(screen.queryByRole('button', { name: 'Id' })).not.toBeInTheDocument()
  })

  it('can be sorted from the keyboard', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    await user.tab()
    expect(screen.getByRole('button', { name: /name/i })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(rowNames()).toEqual(['Alpha', 'Beta', 'Gamma'])
  })

  it('opens on the sort the caller asked for', () => {
    renderWithProviders(
      <ItemsTable
        columns={columns}
        items={items}
        rowKey={(i) => i.id}
        defaultSort={{ key: 'name', dir: 'desc' }}
      />
    )

    expect(rowNames()).toEqual(['Gamma', 'Beta', 'Alpha'])
  })

  it('does not reorder the array it was given', async () => {
    const user = userEvent.setup()
    const caller = [...items]
    renderWithProviders(<ItemsTable columns={columns} items={caller} rowKey={(i) => i.id} />)

    await user.click(screen.getByRole('button', { name: /name/i }))

    expect(caller.map((i) => i.name)).toEqual(['Beta', 'Alpha', 'Gamma'])
  })

  it('calls back with the row that was clicked, after sorting', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    renderWithProviders(
      <ItemsTable columns={columns} items={items} rowKey={(i) => i.id} onRowClick={onRowClick} />
    )

    await user.click(screen.getByRole('button', { name: /name/i }))
    await user.click(screen.getAllByRole('row')[1])

    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ name: 'Alpha' }))
  })

  it('activates a row from the keyboard, not only the mouse', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    renderWithProviders(
      <ItemsTable columns={columns} items={items} rowKey={(i) => i.id} onRowClick={onRowClick} />
    )

    await user.tab()
    await user.tab()
    await user.tab()
    await user.keyboard('{Enter}')

    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ name: 'Beta' }))
  })

  it('also activates a row with the space key', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    renderWithProviders(
      <ItemsTable columns={columns} items={items} rowKey={(i) => i.id} onRowClick={onRowClick} />
    )

    await user.tab()
    await user.tab()
    await user.tab()
    await user.keyboard(' ')

    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ name: 'Beta' }))
  })

  it('keeps a static row out of the tab order', () => {
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    const bodyRows = screen.getAllByRole('row').slice(1)
    bodyRows.forEach((row) => expect(row).not.toHaveAttribute('tabindex'))
  })

  it('does not swallow a row action button into the row itself when onRowClick is set', () => {
    const columnsWithAction: Column<ItemFixture>[] = [
      ...columns,
      { key: 'action', title: '', render: () => <Button onClick={() => {}}>Restore</Button> },
    ]
    renderWithProviders(
      <ItemsTable
        columns={columnsWithAction}
        items={items}
        rowKey={(i) => i.id}
        onRowClick={() => {}}
      />
    )

    expect(screen.getAllByRole('button', { name: /restore/i })).toHaveLength(items.length)
  })

  it('renders column headers in the mono tracked-label role', () => {
    renderWithProviders(
      <ItemsTable
        columns={[{ key: 'name', title: 'Name', render: (i: { name: string }) => i.name }]}
        items={[{ name: 'a' }]}
        rowKey={(i) => i.name}
      />
    )
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveClass('font-mono')
  })

  it('sizes a sortable header label exactly like a non-sortable one', () => {
    renderWithProviders(<ItemsTable columns={columns} items={items} rowKey={(i) => i.id} />)

    const sortable = screen.getByRole('button', { name: /name/i })
    const plain = screen.getByRole('columnheader', { name: 'Id' }).querySelector('span')
    expect(plain).not.toBeNull()

    expect(effectiveFontSize(sortable)).toBe(effectiveFontSize(plain as HTMLElement))
    expect(effectiveFontSize(sortable)).toBe(
      declaredFontSize(screen.getByRole('columnheader', { name: /name/i }))
    )
  })
})

const FONT_SIZE_UTILITY = /^text-(xs|sm|base|[2-9]?xl|\[[^\]]+\])$/

function declaredFontSize(el: HTMLElement): string | undefined {
  return Array.from(el.classList).find((c) => FONT_SIZE_UTILITY.test(c))
}

function effectiveFontSize(el: HTMLElement): string {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const declared = declaredFontSize(node)
    if (declared) return declared
  }
  return 'inherited from the document'
}
