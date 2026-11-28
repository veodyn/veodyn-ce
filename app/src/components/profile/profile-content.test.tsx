import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderWithProviders, resetStores } from '@/test/utils'
import { ProfileContent } from './profile-content'

vi.mock('@/hooks/use-queries', () => ({
  useMyQueries: () => ({ data: undefined, isLoading: false, isError: true }),
}))

afterEach(() => resetStores())

describe('ProfileContent', () => {
  it('renders the two sections it owns', async () => {
    renderWithProviders(<ProfileContent userId={2} />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your queries/i })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: /your dashboards/i })).toBeInTheDocument()
    })
  })

  it('reports a refused read in the section that made it, and leaves the others standing', async () => {
    renderWithProviders(<ProfileContent userId={2} />)

    expect(await screen.findByText('Unable to load your queries.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /your dashboards/i })).toBeInTheDocument()
    expect(screen.queryByText('Unable to load your dashboards.')).not.toBeInTheDocument()
  })
})
