import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import { ConfigProvider } from '@/components/config/config-provider'
import { toClientConfig, NEUTRAL_CONFIG } from '@/lib/config-schema'
import * as useCatalogModule from '@/hooks/use-catalog'
import { mockDatasets } from '@/lib/mock-data'
import { required } from '@/lib/required'
import DataCatalogPage from './page'

vi.mock('@/hooks/use-catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/use-catalog')>()
  return { ...actual, useCatalog: vi.fn(actual.useCatalog) }
})
const useCatalogSpy = vi.mocked(useCatalogModule.useCatalog)

afterEach(() => resetStores())

const configValue = toClientConfig({
  ...NEUTRAL_CONFIG,
  domains: [
    { key: 'transit', label: 'Transit' },
    { key: 'freeway', label: 'Freeways' },
    { key: 'rail', label: 'Rail' },
  ],
})

function renderPage() {
  return renderWithProviders(
    <ConfigProvider value={configValue}>
      <DataCatalogPage />
    </ConfigProvider>
  )
}

const transitDataset = required(
  mockDatasets.find((d) => d.domain === 'transit' && d.sampleQueryId === null),
  'a transit dataset with no sample query'
)
const railDataset = required(
  mockDatasets.find((d) => d.domain === 'rail'),
  'the rail dataset'
)
const availabilityDataset = required(
  mockDatasets.find((d) => d.tags.includes('availability') && d.tags.includes('bike-share')),
  'the dataset tagged availability and bike-share'
)
const SEARCH_TERM = transitDataset.name.split(' ')[0].toLowerCase()

describe('DataCatalogPage', () => {
  it('renders the Data Catalog heading', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Data Catalog' })).toBeInTheDocument()
  })

  it('renders a seeded dataset name', async () => {
    renderPage()
    expect(await screen.findByText(transitDataset.name)).toBeInTheDocument()
  })

  it('filters the list as the user types in search', async () => {
    renderPage()
    await screen.findByText(transitDataset.name)
    expect(screen.getByText(railDataset.name)).toBeInTheDocument()

    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /search datasets/i }), SEARCH_TERM)

    expect(screen.getByText(transitDataset.name)).toBeInTheDocument()
    expect(screen.queryByText(railDataset.name)).not.toBeInTheDocument()
  })

  it('finds a dataset by a tag, not just by its name', async () => {
    renderPage()
    await screen.findByText(transitDataset.name)

    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /search datasets/i }), 'availability')

    expect(screen.getByText(availabilityDataset.name)).toBeInTheDocument()
    expect(screen.queryByText(transitDataset.name)).not.toBeInTheDocument()
  })

  it('matches a tag whatever case it is typed in', async () => {
    renderPage()
    await screen.findByText(transitDataset.name)

    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /search datasets/i }), 'Bike-Share')

    expect(screen.getByText(availabilityDataset.name)).toBeInTheDocument()
  })

  it('filters to a single domain when one is selected', async () => {
    renderPage()
    await screen.findByText(transitDataset.name)

    const user = userEvent.setup()
    await user.click(screen.getByLabelText('Filter by domain'))
    await user.click(screen.getByText('Rail'))

    expect(screen.getByText(railDataset.name)).toBeInTheDocument()
    expect(screen.queryByText(transitDataset.name)).not.toBeInTheDocument()
  })

  it('exposes the search box by an accessible name for screen readers', async () => {
    renderPage()
    await screen.findByText(transitDataset.name)

    expect(screen.getByRole('searchbox', { name: /search datasets/i })).toBeInTheDocument()
  })

  it('shows a distinct outage message when the catalog query errors, not the empty-filter message', async () => {
    useCatalogSpy.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useCatalogModule.useCatalog>)

    renderPage()

    expect(
      await screen.findByText(/unable to load the catalog\. the catalog service may be unavailable\./i)
    ).toBeInTheDocument()
    expect(screen.queryByText('No datasets match.')).not.toBeInTheDocument()
  })
})
