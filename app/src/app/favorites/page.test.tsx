import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { featureList } from '@/features'
import { useMockDataStore } from '@/stores/mock-data-store'
import type { FeatureDescriptor } from '@/features/types'
import FavoritesPage from './page'

const mockRegistry = vi.hoisted(() => {
  const icon = (() => null) as unknown as import('lucide-react').LucideIcon
  const registry: Record<string, FeatureDescriptor> = {
    gadgets: {
      id: 'gadgets',
      nav: [
        { label: 'Gadgets', href: '/gadgets', icon, section: 'library' },
        { label: 'Gadget Links', href: '/admin/gadget-links', icon, section: 'admin' },
      ],
      routes: [],
      searchType: { type: 'gadget', label: 'Gadgets', noun: 'gadget', icon },
      slots: { 'favorites.section': async () => ({ default: () => null }) },
    },
  }
  return registry
})

vi.mock('@/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features')>()
  return {
    ...actual,
    FEATURES: mockRegistry,
    featureList: (registry = mockRegistry) => actual.featureList(registry),
    enabledFeatures: (config: import('@/lib/config-schema').ClientConfig, registry = mockRegistry) =>
      actual.enabledFeatures(config, registry),
  }
})
vi.mock('@/features/generated-registry', () => ({ FEATURES: mockRegistry }))

const PRISTINE_FAVORITES = useMockDataStore.getState().favorites

afterEach(() => {
  resetStores()
  useMockDataStore.setState({ favorites: PRISTINE_FAVORITES })
})

function setFavorites({ queries, dashboards }: { queries: number[]; dashboards: number[] }) {
  const store = useMockDataStore.getState()
  useMockDataStore.setState({
    queries: store.queries.map((q) => ({ ...q, is_favorite: queries.includes(q.id) })),
    dashboards: store.dashboards.map((d) => ({ ...d, is_favorite: dashboards.includes(d.id) })),
  })
}

describe('FavoritesPage', () => {
  it('lists the starred queries and dashboards, in their own sections', async () => {
    setFavorites({ queries: [1], dashboards: [1] })
    const { queries, dashboards } = useMockDataStore.getState()

    renderWithProviders(<FavoritesPage />)

    const queriesSection = await screen.findByRole('region', { name: 'Queries' })
    expect(await within(queriesSection).findByText(queries[0].name)).toBeInTheDocument()

    const dashboardsSection = screen.getByRole('region', { name: 'Dashboards' })
    expect(await within(dashboardsSection).findByText(dashboards[0].name)).toBeInTheDocument()
  })

  it('leaves out what is not starred', async () => {
    const { queries } = useMockDataStore.getState()
    setFavorites({ queries: [queries[0].id], dashboards: [] })

    renderWithProviders(<FavoritesPage />)

    expect(await screen.findByText(queries[0].name)).toBeInTheDocument()
    expect(screen.queryByText(queries[1].name)).not.toBeInTheDocument()
  })

  it('says what to do when nothing is starred, rather than showing two empty tables', async () => {
    setFavorites({ queries: [], dashboards: [] })

    renderWithProviders(<FavoritesPage />)

    expect(await screen.findByText(/Nothing starred yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Queries' })).toHaveAttribute('href', '/queries')
    expect(screen.getByRole('link', { name: 'Dashboards' })).toHaveAttribute('href', '/dashboards')
  })

  it('names the starrable kinds the installed features contribute, from their own nav rows', async () => {
    setFavorites({ queries: [], dashboards: [] })

    renderWithProviders(<FavoritesPage />)

    await screen.findByText(/Nothing starred yet/i)
    const expected = featureList()
      .filter((feature) => feature.slots?.['favorites.section'] !== undefined)
      .flatMap((feature) => feature.nav.filter((row) => row.section === 'library'))
    expect(expected.length).toBeGreaterThan(0)
    for (const row of expected) {
      expect(screen.getByRole('link', { name: row.label })).toHaveAttribute('href', row.href)
    }
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/queries',
      '/dashboards',
      ...expected.map((row) => row.href),
    ])
  })

  it('does not claim nothing is starred while a sidecar star is waiting for its section', async () => {
    setFavorites({ queries: [], dashboards: [] })
    useMockDataStore.getState().toggleVeodynFavorite('gadget', 'a-star-this-page-cannot-resolve')

    renderWithProviders(<FavoritesPage />)

    expect(await screen.findByRole('region', { name: 'Queries' })).toBeInTheDocument()
    expect(screen.queryByText(/Nothing starred yet/i)).not.toBeInTheDocument()
  })

  it('renders the empty state through the shared primitive, keeping its card chrome', async () => {
    setFavorites({ queries: [], dashboards: [] })

    renderWithProviders(<FavoritesPage />)

    const message = await screen.findByText(/Nothing starred yet/i)
    const empty = message.closest('[class*="rounded-lg"]')
    expect(empty?.className).toContain('bg-card')
  })
})
