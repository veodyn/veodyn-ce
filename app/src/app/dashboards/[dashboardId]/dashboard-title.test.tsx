import { describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/hooks/use-dashboards', () => ({
  useDashboard: () => ({
    data: { id: 1, name: 'Transit Overview', tags: [], widgets: [] },
    isLoading: false,
  }),
  useUpdateDashboard: () => ({ mutate: vi.fn() }),
  useShareDashboard: () => ({ mutate: vi.fn() }),
  useUnshareDashboard: () => ({ mutate: vi.fn() }),
  useArchiveDashboard: () => ({ mutate: vi.fn(), isPending: false }),
  useUnarchiveDashboard: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/use-widgets', () => ({
  useCreateWidget: () => ({ mutate: vi.fn() }),
  useUpdateWidget: () => ({ mutate: vi.fn() }),
  useDeleteWidget: () => ({ mutate: vi.fn() }),
  useSaveLayout: () => ({ mutate: vi.fn() }),
}))

vi.mock('@/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features')>()
  return { ...actual, hasFeature: (id: string) => actual.hasFeature(id, {}) }
})

import DashboardViewPage from '@/app/dashboards/[dashboardId]/page'

describe('dashboard detail favorite', () => {
  it('offers a favorite toggle beside the title', async () => {
    await act(async () => {
      renderWithProviders(<DashboardViewPage params={Promise.resolve({ dashboardId: '1' })} />)
    })

    expect(screen.getByRole('button', { name: 'Add to favorites' })).toBeInTheDocument()
  })
})

describe('dashboard detail title', () => {
  it('renders the dashboard name in the display serif', async () => {
    await act(async () => {
      renderWithProviders(<DashboardViewPage params={Promise.resolve({ dashboardId: '1' })} />)
    })
    expect(screen.getByText('Transit Overview')).toHaveClass('font-display')
  })

  it('offers no way into the presentation route on a build with no wall package', async () => {
    await act(async () => {
      renderWithProviders(<DashboardViewPage params={Promise.resolve({ dashboardId: '1' })} />)
    })
    expect(screen.queryByRole('button', { name: /present/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /present/i })).not.toBeInTheDocument()
  })
})
