import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from '@/components/ui/sonner'
import { useToast } from '@/components/shared/toast-provider'

function Harness() {
  const toast = useToast()
  return (
    <>
      <button onClick={() => toast.error('Could not save')}>fail</button>
      <button onClick={() => toast.error('Could not save again')}>fail again</button>
      <button onClick={() => toast.success('Saved')}>succeed</button>
    </>
  )
}

describe('useToast on sonner', () => {
  it('keeps the assertive region mounted before anything happens', () => {
    render(<Toaster />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
  })

  it('surfaces a refusal through an assertive live region', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Harness />
        <Toaster />
      </>
    )

    await user.click(screen.getByRole('button', { name: 'fail' }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save'))
    expect(await screen.findByRole('button', { name: 'Dismiss notification' })).toBeInTheDocument()
  })

  it('announces the newest refusal, not the first, when a second arrives before the first clears', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Harness />
        <Toaster />
      </>
    )

    await user.click(screen.getByRole('button', { name: 'fail' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save'))

    await user.click(screen.getByRole('button', { name: 'fail again' }))

    await waitFor(
      () => expect(screen.getByRole('alert')).toHaveTextContent('Could not save again'),
      { timeout: 1000 }
    )
  })

  it('collapses a repeated identical refusal into the one toast already on screen', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <>
        <Harness />
        <Toaster />
      </>
    )

    await user.click(screen.getByRole('button', { name: 'fail' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save'))

    await user.click(screen.getByRole('button', { name: 'fail' }))

    await waitFor(() =>
      expect(container.querySelectorAll('[data-sonner-toast][data-type="error"]')).toHaveLength(1)
    )
  })

  it('surfaces a confirmation through sonner\'s own polite region, not the assertive one', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <>
        <Harness />
        <Toaster />
      </>
    )

    const politeRegion = container.querySelector('[aria-live="polite"]')
    expect(politeRegion).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'succeed' }))

    await waitFor(() => expect(politeRegion).toHaveTextContent('Saved'))
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
  })
})
