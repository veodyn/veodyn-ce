import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'

const list = { count: 0, results: [] as unknown[], truncated: true }

vi.mock('@/hooks/use-queries', () => ({
  useAllQueries: () => ({ data: list, isLoading: false }),
  useUpdateQuery: () => ({ mutate: vi.fn() }),
}))

import SchedulesPage from './page'

describe('SchedulesPage when the read was cut short', () => {
  it('warns even though it has nothing to list', async () => {
    renderWithProviders(<SchedulesPage />)

    expect(await screen.findByRole('status')).toHaveTextContent(/some schedules may not be shown/i)
  })

  it('does not claim nothing is scheduled when it has not looked everywhere', async () => {
    renderWithProviders(<SchedulesPage />)

    expect(screen.queryByText(/no query has a refresh schedule yet/i)).not.toBeInTheDocument()
    expect(await screen.findByText(/there are more it did not read/i)).toBeInTheDocument()
  })
})
