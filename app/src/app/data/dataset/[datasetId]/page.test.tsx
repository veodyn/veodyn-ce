import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import * as useCatalogModule from '@/hooks/use-catalog'
import { mockDatasets } from '@/lib/mock-data'
import { required } from '@/lib/required'
import DatasetDetailPage from './page'

vi.mock('@/features/generated-registry', () => ({ FEATURES: {} }))

vi.mock('@/hooks/use-catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/use-catalog')>()
  return { ...actual, useDataset: vi.fn(actual.useDataset) }
})
const useDatasetSpy = vi.mocked(useCatalogModule.useDataset)

afterEach(() => {
  cleanup()

  useDatasetSpy.mockReset()
  resetStores()
})

async function renderPage(datasetId: string) {
  await act(async () => {
    renderWithProviders(<DatasetDetailPage params={Promise.resolve({ datasetId })} />)
  })
}

const railDataset = required(mockDatasets.find((d) => d.domain === 'rail'), 'the rail dataset')
const noQueryDataset = required(
  mockDatasets.find((d) => d.sampleQueryId === null),
  'a dataset with no sample query'
)
const unfiledDataset = required(mockDatasets.find((d) => d.domain === null), 'a dataset with a null domain')

function mmddyy(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(2, 4)}`
}
const coverageStart = mmddyy(railDataset.coverage.start)
const coverageEnd = mmddyy(railDataset.coverage.end)

describe('DatasetDetailPage', () => {
  it('renders the dataset name, schema, freshness, coverage and row count, and a working query CTA', async () => {
    await renderPage(railDataset.id)

    const heading = await screen.findByText(railDataset.name)
    expect(heading).toHaveClass('font-display')

    const distinctiveColumn = required(
      railDataset.schema.find((c) => c.name !== 'date'),
      'a rail dataset column other than date'
    )
    expect(screen.getByText(distinctiveColumn.name)).toBeInTheDocument()

    expect(await screen.findByText('Down')).toBeInTheDocument()

    const coverage = screen.getByText(new RegExp(coverageStart.replace(/\//g, '\\/')))
    expect(coverage).toHaveClass('font-mono', 'tabular-nums')
    expect(coverage).toHaveTextContent(coverageEnd)

    const rowCount = screen.getByText(railDataset.rowCount.toLocaleString())
    expect(rowCount).toHaveClass('font-mono', 'tabular-nums')

    const cta = screen.getByRole('button', { name: /query this dataset/i })
    expect(cta).toHaveAttribute('href', `/queries/${railDataset.sampleQueryId}`)
  })

  it('sends the CTA to /queries/new when the dataset has no sample query', async () => {
    await renderPage(noQueryDataset.id)
    await screen.findByText(noQueryDataset.name)

    const cta = screen.getByRole('button', { name: /query this dataset/i })
    expect(cta).toHaveAttribute('href', '/queries/new')
  })

  it('renders a not-found state for an unknown dataset id', async () => {
    await renderPage('does-not-exist')

    expect(await screen.findByText(/dataset not found/i)).toBeInTheDocument()
  })

  it('links a non-null domain to its hub', async () => {
    await renderPage(railDataset.id)
    await screen.findByText(railDataset.name)

    const domainLink = screen.getByRole('link', { name: new RegExp(`domain: ${railDataset.domain}`, 'i') })
    expect(domainLink).toHaveAttribute('href', `/data/${railDataset.domain}`)
  })

  it('renders no domain link for a dataset with a null domain', async () => {
    await renderPage(unfiledDataset.id)
    await screen.findByText(unfiledDataset.name)

    expect(screen.queryByText(/^Domain:/)).not.toBeInTheDocument()
  })

  it('renders no wrapper element for the dataset.records slot when nothing is installed', async () => {
    await renderPage(railDataset.id)

    const schemaSection = (await screen.findByText('Schema')).closest('div.mt-6')
    expect(schemaSection).not.toBeNull()
    expect(schemaSection?.parentElement?.lastElementChild).toBe(schemaSection)
  })

  it('hides the freshness badge for a contributed dataset, which no feed updates', async () => {
    useDatasetSpy.mockReturnValue({
      data: { ...railDataset, origin: 'contributed', writable: true },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCatalogModule.useDataset>)

    await renderPage(railDataset.id)

    await screen.findByText(railDataset.name)
    expect(screen.queryByText(/stale|fresh|down/i)).not.toBeInTheDocument()
  })

  it('leaves the schema table off a contributed dataset, whose records already carry it', async () => {
    useDatasetSpy.mockReturnValue({
      data: { ...railDataset, origin: 'contributed', writable: true },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCatalogModule.useDataset>)

    await renderPage(railDataset.id)

    await screen.findByText(railDataset.name)
    expect(screen.queryByText('Schema')).not.toBeInTheDocument()
  })

  it('gives a contributed dataset the full page width', async () => {
    useDatasetSpy.mockReturnValue({
      data: { ...railDataset, origin: 'contributed', writable: true },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCatalogModule.useDataset>)

    await renderPage(railDataset.id)

    await screen.findByText(railDataset.name)
    expect(document.querySelector('.max-w-3xl')).toBeNull()
  })

  it('keeps the schema table and the narrow column on a read-only contributed dataset, which has no records to carry it', async () => {
    useDatasetSpy.mockReturnValue({
      data: { ...railDataset, origin: 'contributed', writable: false },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useCatalogModule.useDataset>)

    await renderPage(railDataset.id)

    await screen.findByText(railDataset.name)
    expect(screen.getByText('Schema')).toBeInTheDocument()
    expect(document.querySelector('.max-w-3xl')).not.toBeNull()
  })

  it('keeps a captured dataset narrow, which is the control for the width above', async () => {
    await renderPage(railDataset.id)

    await screen.findByText(railDataset.name)
    expect(document.querySelector('.max-w-3xl')).not.toBeNull()
  })

  it('shows a distinct outage message when the dataset query errors, not the not-found message', async () => {
    useDatasetSpy.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useCatalogModule.useDataset>)

    await renderPage(railDataset.id)

    expect(
      await screen.findByText(/unable to load this dataset\. the catalog service may be unavailable\./i)
    ).toBeInTheDocument()
    expect(screen.queryByText(/dataset not found/i)).not.toBeInTheDocument()
  })
})
