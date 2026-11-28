import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'
import * as useCatalogModule from '@/hooks/use-catalog'
import type { Dataset } from '@/types/catalog'

vi.mock('@/features/generated-registry', () => ({ FEATURES: {} }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/hooks/use-queries', () => ({
  useFavoriteQueries: () => ({ data: { results: [] } }),
  useRecentQueries: () => ({ data: { results: [] } }),
}))
vi.mock('@/hooks/use-dashboards', () => ({
  useFavoriteDashboards: () => ({ data: { results: [] } }),
}))
vi.mock('@/components/home/assistant-widget', () => ({
  AssistantWidget: () => null,
}))
vi.mock('@/hooks/use-catalog', () => ({
  useDomainHubs: vi.fn(() => ({ data: [] })),
  useCatalog: vi.fn(() => ({ data: [] })),
}))
const useDomainHubsSpy = vi.mocked(useCatalogModule.useDomainHubs)
const useCatalogSpy = vi.mocked(useCatalogModule.useCatalog)

import HomePage from '@/app/page'

function renderHome() {
  return renderWithProviders(<HomePage />)
}

const dataset: Dataset = {
  id: 'fresh-feed',
  name: 'Freshest Feed',
  description: '',
  domain: null,
  schema: [],
  freshness: { lastUpdatedAt: '2026-07-22T06:00:00Z', status: 'fresh' },
  coverage: { start: '2020-01-01T00:00:00Z', end: '2026-07-22T00:00:00Z' },
  rowCount: 100,
  sources: [],
  tags: [],
  sampleQueryId: null,
  origin: 'capture',
  writable: false,
}

afterEach(() => {
  useDomainHubsSpy.mockReturnValue({ data: [] } as unknown as ReturnType<
    typeof useCatalogModule.useDomainHubs
  >)
  useCatalogSpy.mockReturnValue({ data: [] } as unknown as ReturnType<
    typeof useCatalogModule.useCatalog
  >)
})

describe('HomePage', () => {
  it('renders a serif greeting with the configured brand name', () => {
    renderHome()
    const heading = screen.getByRole('heading', { name: /Veodyn/ })
    expect(heading).toHaveClass('font-display')
  })

  it('renders the omnisearch input shell', () => {
    renderHome()
    expect(screen.getByLabelText('Omnisearch')).toBeInTheDocument()
  })

  it('no longer renders the removed marketing-card grid', () => {
    renderHome()
    expect(screen.queryByText('Freeway Systems')).not.toBeInTheDocument()
    expect(screen.queryByText('Data Exchange Features')).not.toBeInTheDocument()
  })

  it('does not render the notable-changes strip when there is no notable data', () => {
    renderHome()
    expect(screen.queryByText('Notable changes')).not.toBeInTheDocument()
  })

  it('renders the strip with what the community can compute when the catalog has datasets', () => {
    useCatalogSpy.mockReturnValue({ data: [dataset] } as unknown as ReturnType<
      typeof useCatalogModule.useCatalog
    >)

    renderHome()

    expect(screen.getByText('Notable changes')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Freshest Feed/ })).toHaveAttribute(
      'href',
      '/data/dataset/fresh-feed'
    )
  })
})
