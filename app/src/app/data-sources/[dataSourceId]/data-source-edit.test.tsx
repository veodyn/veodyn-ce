import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { mockDataSources } from '@/lib/mock-data'
import { required } from '@/lib/required'
import DataSourceEditPage from '@/app/data-sources/[dataSourceId]/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))

afterEach(() => resetStores())

async function renderPage(dataSourceId: string) {
  await act(async () => {
    renderWithProviders(<DataSourceEditPage params={Promise.resolve({ dataSourceId })} />)
  })
}

const dataSource1 = required(mockDataSources.find((d) => d.id === 1), 'data source 1')
const dataSource1User = String(required(dataSource1.options.user, 'data source 1 user option'))
const dataSource1Dbname = String(required(dataSource1.options.dbname, 'data source 1 dbname option'))

describe('the data source edit form', () => {
  it('shows the stored name, not an empty field', async () => {
    await renderPage('1')

    expect(await screen.findByLabelText('Name')).toHaveValue(dataSource1.name)
  })

  it('shows stored option values rather than the type schema defaults', async () => {
    await renderPage('1')

    expect(await screen.findByLabelText('User')).toHaveValue(dataSource1User)
    expect(screen.getByLabelText('Database Name')).toHaveValue(dataSource1Dbname)
  })

  it('marks the required schema field and leaves an optional one unmarked', async () => {
    await renderPage('1')
    await screen.findByLabelText('Name')

    expect(screen.getByText('URL').querySelector('[data-slot="required-marker"]')).not.toBeNull()
    expect(screen.getByRole('textbox', { name: 'URL' })).toBeRequired()

    expect(screen.getByText('User').querySelector('[data-slot="required-marker"]')).toBeNull()
    expect(screen.getByLabelText('User')).not.toBeRequired()
  })

  it('says the data source is not found, instead of loading forever', async () => {
    await renderPage('9999')

    expect(await screen.findByText('Data source not found.')).toBeInTheDocument()
  })
})
