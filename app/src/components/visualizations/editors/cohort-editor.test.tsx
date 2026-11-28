import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryResultColumn } from '@/lib/mock-data'
import { renderWithProviders, resetStores } from '@/test/utils'
import { CohortEditor } from './cohort-editor'

afterEach(() => resetStores())

const columns: QueryResultColumn[] = [
  { name: 'signup_week', friendly_name: 'Signup Week', type: 'date' },
  { name: 'week_number', friendly_name: 'Week Number', type: 'integer' },
  { name: 'cohort_size', friendly_name: 'Cohort Size', type: 'integer' },
  { name: 'active_users', friendly_name: 'Active Users', type: 'integer' },
]

const seededOptions = {
  dateColumn: 'signup_week',
  stageColumn: 'week_number',
  totalColumn: 'cohort_size',
  valueColumn: 'active_users',
  mode: 'simple',
}

const cohortSelect = () => screen.getByRole('combobox', { name: 'Cohort Column' })
const stageSelect = () => screen.getByRole('combobox', { name: 'Stage Column' })
const totalSelect = () => screen.getByRole('combobox', { name: 'Cohort Total Column' })
const valueSelect = () => screen.getByRole('combobox', { name: 'Value Column' })

describe('CohortEditor', () => {
  it('reflects the seeded column for every field, each off its own key', () => {
    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={() => {}} />
    )

    expect(screen.getAllByRole('combobox')).toHaveLength(4)
    expect(cohortSelect()).toHaveTextContent('signup_week')
    expect(stageSelect()).toHaveTextContent('week_number')
    expect(totalSelect()).toHaveTextContent('cohort_size')
    expect(valueSelect()).toHaveTextContent('active_users')
  })

  it('does not call onChange on mount', () => {
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows nothing outstanding once all four columns are set', () => {
    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={() => {}} />
    )

    expect(screen.queryByText(/still needed/i)).not.toBeInTheDocument()
  })

  it('names the columns still missing, and only those', () => {
    renderWithProviders(
      <CohortEditor
        options={{ dateColumn: 'signup_week', totalColumn: 'cohort_size' }}
        columns={columns}
        onChange={() => {}}
      />
    )

    const hint = screen.getByText(/still needed/i)
    expect(hint).toHaveTextContent('Stage Column')
    expect(hint).toHaveTextContent('Value Column')
    expect(hint).not.toHaveTextContent('Cohort Total Column')
  })
})

describe('CohortEditor writes each column to its own option key', () => {
  it('writes dateColumn when the Cohort Column changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(cohortSelect())
    await user.click(await screen.findByRole('option', { name: 'week_number' }))

    expect(onChange).toHaveBeenCalledWith({
      dateColumn: 'week_number',
      stageColumn: 'week_number',
      totalColumn: 'cohort_size',
      valueColumn: 'active_users',
      mode: 'simple',
    })
  })

  it('writes stageColumn when the Stage Column changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(stageSelect())
    await user.click(await screen.findByRole('option', { name: 'cohort_size' }))

    expect(onChange).toHaveBeenCalledWith({
      dateColumn: 'signup_week',
      stageColumn: 'cohort_size',
      totalColumn: 'cohort_size',
      valueColumn: 'active_users',
      mode: 'simple',
    })
  })

  it('writes totalColumn when the Cohort Total Column changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(totalSelect())
    await user.click(await screen.findByRole('option', { name: 'active_users' }))

    expect(onChange).toHaveBeenCalledWith({
      dateColumn: 'signup_week',
      stageColumn: 'week_number',
      totalColumn: 'active_users',
      valueColumn: 'active_users',
      mode: 'simple',
    })
  })

  it('writes valueColumn when the Value Column changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(valueSelect())
    await user.click(await screen.findByRole('option', { name: 'signup_week' }))

    expect(onChange).toHaveBeenCalledWith({
      dateColumn: 'signup_week',
      stageColumn: 'week_number',
      totalColumn: 'cohort_size',
      valueColumn: 'signup_week',
      mode: 'simple',
    })
  })

  it('clears the column back to unset when the empty option is chosen', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <CohortEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(stageSelect())
    await user.click(await screen.findByRole('option', { name: 'Select column...' }))

    expect(onChange).toHaveBeenCalledWith({
      dateColumn: 'signup_week',
      stageColumn: '',
      totalColumn: 'cohort_size',
      valueColumn: 'active_users',
      mode: 'simple',
    })
  })
})
