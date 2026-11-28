import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'
import { useMockDataStore } from '@/stores/mock-data-store'
import { required } from '@/lib/required'
import type { FeatureDescriptor } from '@/features/types'
import { DashboardViewActions } from './dashboard-view-actions'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}))

const WALL_INSTALLED: Record<string, FeatureDescriptor> = {
  wall: { id: 'wall', nav: [], routes: [] },
}

let mockRegistry: Record<string, FeatureDescriptor> = WALL_INSTALLED
vi.mock('@/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features')>()
  return {
    ...actual,
    hasFeature: (id: string) => actual.hasFeature(id, mockRegistry),
  }
})

afterEach(() => {
  mockRegistry = WALL_INSTALLED
})

function renderActions() {
  const dashboard = required(
    useMockDataStore.getState().dashboards[0],
    'a dashboard in the fixtures'
  )
  return renderWithProviders(
    <DashboardViewActions dashboard={dashboard} onEdit={vi.fn()} onShare={vi.fn()} />
  )
}

describe('DashboardViewActions', () => {
  it('renders its own actions without waiting on a contributed one', () => {
    renderActions()

    expect(screen.getByRole('button', { name: /present/i })).toHaveAttribute(
      'href',
      '/present/1'
    )
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /share dashboard/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /promote to report/i })).not.toBeInTheDocument()
  })

  it('drops Present, and only Present, on a build with no wall package', () => {
    mockRegistry = {}

    renderActions()

    expect(screen.queryByRole('button', { name: /present/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /share dashboard/i })).toBeInTheDocument()
  })
})
