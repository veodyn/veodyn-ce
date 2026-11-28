import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import NewDataSourcePage from '@/app/data-sources/new/page'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn() }),
}))

beforeEach(() => {
  push.mockClear()
})

afterEach(() => resetStores())

describe('the search box on the data source type picker', () => {
  it('names the field for assistive tech, not just its placeholder', async () => {
    renderWithProviders(<NewDataSourcePage />)

    expect(
      await screen.findByRole('textbox', { name: 'Search data source types' })
    ).toBeInTheDocument()
  })

  it('filters the type list as the query changes', async () => {
    const user = userEvent.setup()
    renderWithProviders(<NewDataSourcePage />)

    expect(await screen.findByRole('button', { name: /MySQL/ })).toBeInTheDocument()

    await user.type(
      screen.getByRole('textbox', { name: 'Search data source types' }),
      'Postgre'
    )

    expect(screen.getByRole('button', { name: /PostgreSQL/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /MySQL/ })).not.toBeInTheDocument()
  })

  it('still opens the configuration step when a filtered type is picked', async () => {
    const user = userEvent.setup()
    renderWithProviders(<NewDataSourcePage />)

    await user.type(
      await screen.findByRole('textbox', { name: 'Search data source types' }),
      'Postgre'
    )
    await user.click(screen.getByRole('button', { name: /PostgreSQL/ }))

    expect(await screen.findByRole('heading', { name: 'New PostgreSQL Data Source' })).toBeInTheDocument()
  })

  it('lets a long type name wrap instead of being cut off inside its card', async () => {
    renderWithProviders(<NewDataSourcePage />)

    const label = await screen.findByText('TMDD Center-to-Center')
    expect(label.className).toContain('whitespace-normal')
    expect(label.className).toContain('min-w-0')
  })
})

describe('the NTCIP 1203 DMS data source form', () => {
  async function openNtcipForm() {
    const user = userEvent.setup()
    renderWithProviders(<NewDataSourcePage />)
    await user.click(await screen.findByRole('button', { name: /NTCIP 1203 DMS/ }))
    return user
  }

  it('shows the community-string cleartext warning, not just a title', async () => {
    await openNtcipForm()

    expect(
      await screen.findByText(/SNMP v1 and v2c send this in plain text on the wire/)
    ).toBeInTheDocument()
  })

  it('blocks a save with malformed JSON in the devices field and names it', async () => {
    const user = await openNtcipForm()

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Test signs')
    await user.type(await screen.findByLabelText(/SNMP Community String/), 'public')
    fireEvent.change(screen.getByLabelText(/Devices \(JSON\)/), { target: { value: '{not valid' } })
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByText(/Fix the invalid JSON/)).toHaveTextContent(/Devices \(JSON\)/)
    expect(push).not.toHaveBeenCalled()
  })

  it('marks the Name field and required schema fields, and leaves the optional one unmarked', async () => {
    await openNtcipForm()

    expect(screen.getByText('Name').querySelector('[data-slot="required-marker"]')).not.toBeNull()
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeRequired()

    const communityInput = await screen.findByLabelText(/SNMP Community String/)
    expect(communityInput).toBeRequired()
    expect(
      screen.getByText('SNMP Community String').querySelector('[data-slot="required-marker"]')
    ).not.toBeNull()

    const versionInput = screen.getByLabelText('SNMP Version')
    expect(versionInput).not.toBeRequired()
    expect(screen.getByText('SNMP Version').querySelector('[data-slot="required-marker"]')).toBeNull()
  })

  it('saves once the devices JSON is fixed', async () => {
    const user = await openNtcipForm()

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Test signs')
    await user.type(await screen.findByLabelText(/SNMP Community String/), 'public')
    fireEvent.change(screen.getByLabelText(/Devices \(JSON\)/), {
      target: { value: '[{"name": "sign-1", "host": "10.0.0.1"}]' },
    })
    await user.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(push).toHaveBeenCalled())
  })
})
