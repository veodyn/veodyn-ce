import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'
import { renderWithProviders, resetStores } from '@/test/utils'
import FavoritesPage from './page'
import { useVeodynFavorites } from '@/hooks/use-favorites'
import { useMockDataStore } from '@/stores/mock-data-store'
import type { FeatureDescriptor } from '@/features/types'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

vi.mock('@/features/generated-registry', async () => {
  const { Star } = await import('lucide-react')
  const FEATURES: Record<string, FeatureDescriptor> = {
    kpis: {
      id: 'kpis',
      nav: [{ label: 'KPIs', href: '/kpis', icon: Star, section: 'library' }],
      routes: [],
      searchType: { type: 'kpi', label: 'KPIs', noun: 'KPI', icon: Star },
      slots: { 'favorites.section': async () => ({ default: () => null }) },
    },
    reports: {
      id: 'reports',
      nav: [{ label: 'Reports', href: '/reports', icon: Star, section: 'library' }],
      routes: [],
      searchType: { type: 'report', label: 'Reports', noun: 'report', icon: Star },
      slots: { 'favorites.section': async () => ({ default: () => null }) },
    },
  }
  return { FEATURES }
})

afterEach(resetStores)

describe('the Favorites page when a read fails', () => {
  it('says so instead of reporting an empty shelf', async () => {
    server.use(
      http.get('/api/favorites', () => new HttpResponse(null, { status: 500 })),
      http.get('/api/kpis', () => HttpResponse.json([])),
      http.get('/api/reports', () => HttpResponse.json([])),
      http.get('*/api/queries', () => HttpResponse.json({ results: [], count: 0, page: 1, page_size: 25 })),
      http.get('*/api/dashboards', () => HttpResponse.json({ results: [], count: 0, page: 1, page_size: 25 }))
    )

    renderWithProviders(<FavoritesPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be read/i)
    expect(screen.queryByText(/Nothing starred yet/)).not.toBeInTheDocument()
  })

  it('falls back to fixtures when the sidecar is simply not wired up', async () => {
    server.use(
      http.get('/api/favorites', () =>
        HttpResponse.json({ error: 'KPI_API_URL not configured' }, { status: 503 })
      )
    )
    useMockDataStore.getState().toggleVeodynFavorite('kpi', 'on-time-performance')

    function wrapper({ children }: { children: ReactNode }) {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(() => useVeodynFavorites(), { wrapper })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data).toEqual({ kpi: ['on-time-performance'], report: [] })
    expect(result.current.isError).toBe(false)
  })
})
