import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryResultColumn } from '@/lib/mock-data'
import { renderWithProviders, resetStores } from '@/test/utils'
import { HeatmapEditor } from './heatmap-editor'

const columns: QueryResultColumn[] = [
  { name: 'month', friendly_name: 'Month', type: 'date' },
  { name: 'region', friendly_name: 'Region', type: 'string' },
  { name: 'revenue', friendly_name: 'Revenue', type: 'float' },
  { name: 'notes', friendly_name: 'Notes', type: 'string' },
]

afterEach(() => resetStores())

describe('HeatmapEditor', () => {
  it('renders every column mapping seeded from options', () => {
    renderWithProviders(
      <HeatmapEditor
        options={{ columnMapping: { month: 'x', region: 'y', revenue: 'value' } }}
        columns={columns}
        onChange={() => {}}
      />
    )

    expect(screen.getByText(/column mapping/i)).toBeInTheDocument()
    expect(screen.getByText('month')).toBeInTheDocument()
    expect(screen.getByText('region')).toBeInTheDocument()
    expect(screen.getByText('revenue')).toBeInTheDocument()
    expect(screen.getByText('notes')).toBeInTheDocument()

    expect(screen.getAllByRole('combobox')).toHaveLength(7)
    expect(screen.getByRole('combobox', { name: 'month' })).toHaveTextContent('X (columns)')
    expect(screen.getByRole('combobox', { name: 'region' })).toHaveTextContent('Y (rows)')
    expect(screen.getByRole('combobox', { name: 'revenue' })).toHaveTextContent('Value')
    expect(screen.getByRole('combobox', { name: 'notes' })).toHaveTextContent('-- unused --')
    expect(screen.getByRole('combobox', { name: 'Aggregation' })).toHaveTextContent('Sum')
    expect(screen.getByRole('combobox', { name: 'Show values' })).toHaveTextContent('Auto (hide on dense grids)')
    expect(screen.getByRole('combobox', { name: 'Sort rows' })).toHaveTextContent('Source order')
  })

  it('passes updated options when a column mapping select changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <HeatmapEditor
        options={{
          columnMapping: { month: 'x', region: 'y', revenue: 'value' },
          colorScheme: 'Blues',
        }}
        columns={columns}
        onChange={onChange}
      />
    )

    await user.click(screen.getByRole('combobox', { name: 'notes' }))
    await user.click(await screen.findByRole('option', { name: 'Y (rows)' }))

    expect(onChange).toHaveBeenCalledWith({
      columnMapping: { month: 'x', region: 'y', revenue: 'value', notes: 'y' },
      colorScheme: 'Blues',
    })
  })
})

describe('HeatmapEditor: show values, clip outliers and sort rows controls', () => {
  const seededOptions = {
    columnMapping: { month: 'x', region: 'y', revenue: 'value' },
    aggregation: 'avg',
    showValues: 'never',
    clipOutliers: true,
    sortRows: 'peak',
  }

  const showValuesSelect = () => screen.getByRole('combobox', { name: 'Show values' })
  const sortRowsSelect = () => screen.getByRole('combobox', { name: 'Sort rows' })

  it('does not call onChange on mount', () => {
    const onChange = vi.fn()

    renderWithProviders(
      <HeatmapEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    expect(onChange).not.toHaveBeenCalled()
  })

  it('defaults show values to auto, clip outliers to unchecked, and sort rows to source order when absent from options', () => {
    renderWithProviders(
      <HeatmapEditor
        options={{ columnMapping: { month: 'x' } }}
        columns={columns}
        onChange={() => {}}
      />
    )

    expect(showValuesSelect()).toHaveTextContent('Auto (hide on dense grids)')
    expect(sortRowsSelect()).toHaveTextContent('Source order')
    expect(screen.getByRole('checkbox', { name: /clip outliers/i })).not.toBeChecked()
  })

  it('reflects seeded non-default values for all three controls, each off its own key', () => {
    renderWithProviders(
      <HeatmapEditor options={seededOptions} columns={columns} onChange={() => {}} />
    )

    expect(showValuesSelect()).toHaveTextContent('Never')
    expect(sortRowsSelect()).toHaveTextContent('By peak cell')
    expect(screen.getByRole('checkbox', { name: /clip outliers/i })).toBeChecked()
  })

  it('passes the whole options object, with the other two new keys unchanged, when show values changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <HeatmapEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(showValuesSelect())
    await user.click(await screen.findByRole('option', { name: 'Always' }))

    expect(onChange).toHaveBeenCalledWith({
      columnMapping: { month: 'x', region: 'y', revenue: 'value' },
      aggregation: 'avg',
      showValues: 'always',
      clipOutliers: true,
      sortRows: 'peak',
    })
  })

  it('passes the whole options object, with clipOutliers false, when the checkbox is unchecked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <HeatmapEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(screen.getByRole('checkbox', { name: /clip outliers/i }))

    expect(onChange).toHaveBeenCalledWith({
      columnMapping: { month: 'x', region: 'y', revenue: 'value' },
      aggregation: 'avg',
      showValues: 'never',
      clipOutliers: false,
      sortRows: 'peak',
    })
  })

  it('passes the whole options object, with the other two new keys unchanged, when sort rows changes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(
      <HeatmapEditor options={seededOptions} columns={columns} onChange={onChange} />
    )

    await user.click(sortRowsSelect())
    await user.click(await screen.findByRole('option', { name: 'By row total' }))

    expect(onChange).toHaveBeenCalledWith({
      columnMapping: { month: 'x', region: 'y', revenue: 'value' },
      aggregation: 'avg',
      showValues: 'never',
      clipOutliers: true,
      sortRows: 'total',
    })
  })
})
