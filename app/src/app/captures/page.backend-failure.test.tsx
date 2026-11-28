import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'

vi.mock('@/hooks/use-captures', () => ({
  useCaptures: () => ({ data: undefined, isLoading: false, isError: true }),
}))

import CapturesPage from './page'

describe('CapturesPage when the capture service fails', () => {
  it('says the service is unavailable rather than that there are no captures', async () => {
    renderWithProviders(<CapturesPage />)

    expect(
      await screen.findByText(/Unable to load captures\. The capture service may be unavailable\./)
    ).toBeInTheDocument()
    expect(screen.queryByText('No captures configured.')).not.toBeInTheDocument()
  })

  it('does not offer a search box over a list it could not load', async () => {
    renderWithProviders(<CapturesPage />)

    await screen.findByText(/may be unavailable/)
    expect(screen.queryByLabelText('Search captures')).not.toBeInTheDocument()
  })
})
