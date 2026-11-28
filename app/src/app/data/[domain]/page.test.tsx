import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { useMockDataStore } from '@/stores/mock-data-store'
import * as useCatalogModule from '@/hooks/use-catalog'
import { mockDashboards, mockDatasets, mockDomainHubs } from '@/lib/mock-data'
import { required } from '@/lib/required'
import DomainHubPage from './page'

vi.mock('@/hooks/use-catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/use-catalog')>()
  return { ...actual, useDomainHub: vi.fn(actual.useDomainHub) }
})
const useDomainHubSpy = vi.mocked(useCatalogModule.useDomainHub)

afterEach(async () => {
  resetStores()
  const actual = await vi.importActual<typeof import('@/hooks/use-catalog')>('@/hooks/use-catalog')
  useDomainHubSpy.mockImplementation(actual.useDomainHub)
})

const CONFIGURED_DOMAINS = [
  { key: 'transit', label: 'Transit' },
  { key: 'freeway', label: 'Freeways' },
]

async function renderPage(domain: string, domains = CONFIGURED_DOMAINS) {
  await act(async () => {
    renderWithProviders(<DomainHubPage params={Promise.resolve({ domain })} />, {
      config: { domains },
    })
  })
}

const transitHub = required(mockDomainHubs.find((h) => h.key === 'transit'), 'the transit hub')
const transitCounter = required(transitHub.counters[0], 'a counter on the transit hub')
const transitDatasetNames = transitHub.datasetIds.map(
  (id) => required(mockDatasets.find((d) => d.id === id), `dataset ${id}`).name
)
const overviewDashboard = required(
  mockDashboards.find((d) => d.id === transitHub.dashboardIds[0]),
  "the transit hub's first dashboard"
)
const secondDashboard = required(
  mockDashboards.find((d) => d.id === transitHub.dashboardIds[1]),
  "the transit hub's second dashboard"
)

describe('DomainHubPage', () => {
  it('renders the hub label, a counter, and a DatasetCard per dataset in hub.datasetIds', async () => {
    await renderPage('transit')

    const heading = await screen.findByText(transitHub.label)
    expect(heading).toHaveClass('font-display')

    expect(screen.getByText(transitCounter.label)).toBeInTheDocument()
    expect(screen.getByText(transitCounter.value.toLocaleString())).toBeInTheDocument()

    for (const name of transitDatasetNames) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
  })

  it('renders the hub dashboards as links to /dashboards/<id>', async () => {
    await renderPage('transit')
    await screen.findByText(transitHub.label)

    const overviewLink = screen.getByRole('link', { name: new RegExp(overviewDashboard.name, 'i') })
    expect(overviewLink).toHaveAttribute('href', `/dashboards/${overviewDashboard.id}`)

    const secondLink = screen.getByRole('link', { name: new RegExp(secondDashboard.name, 'i') })
    expect(secondLink).toHaveAttribute('href', `/dashboards/${secondDashboard.id}`)
  })

  it('renders a not-found state for an unknown domain key', async () => {
    await renderPage('does-not-exist')

    expect(await screen.findByText(/domain not found/i)).toBeInTheDocument()
  })

  it('never seeds a domain hub with key "dataset" (the static /data/dataset route must win)', () => {
    const { domainHubs } = useMockDataStore.getState()
    expect(domainHubs.length).toBeGreaterThan(0)
    for (const hub of domainHubs) {
      expect(hub.key).not.toBe('dataset')
    }
  })

  it('renders a link for every hub dashboardId, even one not in the loaded dashboards page', async () => {
    const original = useMockDataStore.getState().domainHubs
    useMockDataStore.setState({
      domainHubs: original.map((hub) =>
        hub.key === 'transit' ? { ...hub, dashboardIds: [...hub.dashboardIds, 999] } : hub
      ),
    })

    try {
      await renderPage('transit')
      await screen.findByText(transitHub.label)

      const fallbackLink = screen.getByRole('link', { name: /dashboard 999/i })
      expect(fallbackLink).toHaveAttribute('href', '/dashboards/999')
    } finally {
      useMockDataStore.setState({ domainHubs: original })
    }
  })

  it('shows a distinct outage message when the domain hub query errors, not the not-found message', async () => {
    useDomainHubSpy.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useCatalogModule.useDomainHub>)

    await renderPage('transit')

    expect(
      await screen.findByText(/unable to load this domain\. the catalog service may be unavailable\./i)
    ).toBeInTheDocument()
    expect(screen.queryByText(/domain not found/i)).not.toBeInTheDocument()
  })

  it('refuses a key the instance config does not declare', async () => {
    await renderPage('totally-made-up')

    expect(await screen.findByText(/domain not found/i)).toBeInTheDocument()
    expect(screen.queryByText('Totally Made Up')).not.toBeInTheDocument()
  })

  it('refuses every key when the instance configures no domains', async () => {
    await renderPage('transit', [])

    expect(await screen.findByText(/domain not found/i)).toBeInTheDocument()
  })
})
