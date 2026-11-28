import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryResultColumn } from '@/lib/mock-data'
import { renderWithProviders, resetStores } from '@/test/utils'
import { ChartEditor } from './chart-editor'

const columns: QueryResultColumn[] = [
  { name: 'day', friendly_name: 'Day', type: 'date' },
  { name: 'value', friendly_name: 'Value', type: 'float' },
]

afterEach(() => resetStores())

describe('ChartEditor', () => {
  it('offers the per-series section when result data is available to name the series', () => {
    renderWithProviders(
      <ChartEditor
        options={{ globalSeriesType: 'line', columnMapping: { day: 'x', value: 'y' } }}
        columns={columns}
        data={{ columns, rows: [{ day: '2026-01-01', value: 1 }] }}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Series')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Rename value' })).toBeInTheDocument()
  })

  it('writes the datetime x-axis override for a line chart', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'line' }} columns={columns} onChange={onChange} />,
    )

    await user.click(screen.getByRole('combobox', { name: 'X Axis Type' }))
    await user.click(await screen.findByRole('option', { name: 'Datetime' }))

    expect(onChange).toHaveBeenCalledWith({
      globalSeriesType: 'line',
      xAxis: { type: 'datetime' },
    })
  })

  it('writes Redash own auto spelling when the x-axis type is set back to Auto', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(
      <ChartEditor
        options={{ globalSeriesType: 'line', xAxis: { type: 'datetime' } }}
        columns={columns}
        onChange={onChange}
      />,
    )

    await user.click(screen.getByRole('combobox', { name: 'X Axis Type' }))
    await user.click(await screen.findByRole('option', { name: 'Auto (detect)' }))

    expect(onChange).toHaveBeenCalledWith({
      globalSeriesType: 'line',
      xAxis: { type: '-' },
    })
  })

  it('offers Reverse x axis for a line chart and writes it', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'line' }} columns={columns} onChange={onChange} />,
    )

    await user.click(screen.getByRole('checkbox', { name: 'Reverse x axis' }))

    expect(onChange).toHaveBeenCalledWith({ globalSeriesType: 'line', reverseX: true })
  })

  it('offers scatter the x-axis type but not Reverse x axis, which only buildChartData honors', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'scatter' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByRole('combobox', { name: 'X Axis Type' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Reverse x axis' })).not.toBeInTheDocument()
  })

  it('offers a pie chart no x-axis controls at all', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'pie' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.queryByRole('combobox', { name: 'X Axis Type' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Reverse x axis' })).not.toBeInTheDocument()
  })

  it('does not offer Index to 100 for a scatter chart, since indexing is not implemented for scatter', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'scatter' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.queryByText('Index to 100')).not.toBeInTheDocument()
  })

  it('still offers Index to 100 for a line chart', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'line' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByText('Index to 100')).toBeInTheDocument()
  })

  it('still offers the log scale and range controls for a scatter chart, since those are implemented for it', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'scatter' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByText('Log scale')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('min')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('max')).toBeInTheDocument()
  })

  it('ticks Index to 100 for a migrated chart that has no stored indexed option, but did use a legacy right axis', () => {
    renderWithProviders(
      <ChartEditor
        options={{ globalSeriesType: 'line', seriesOptions: { revenue: { yAxis: 1 } } }}
        columns={columns}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('checkbox', { name: 'Index to 100' })).toBeChecked()
  })

  it('disables the log scale toggle and range inputs, with a reason, when the chart is effectively indexed', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'line', indexed: true }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByRole('checkbox', { name: 'Log scale' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByPlaceholderText('min')).toBeDisabled()
    expect(screen.getByPlaceholderText('max')).toBeDisabled()
    expect(screen.getByText(/not available on an indexed chart/i)).toBeInTheDocument()
  })

  it('leaves the log scale toggle and range inputs enabled when the chart is not indexed', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'line', indexed: false }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByRole('checkbox', { name: 'Log scale' })).not.toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByPlaceholderText('min')).not.toBeDisabled()
    expect(screen.getByPlaceholderText('max')).not.toBeDisabled()
  })

  it('disables adding or editing reference lines, with a reason, when the chart is effectively indexed', () => {
    renderWithProviders(
      <ChartEditor
        options={{ globalSeriesType: 'line', indexed: true, referenceLines: [{ value: 10, label: 'Target' }] }}
        columns={columns}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: '+ Add' })).toBeDisabled()
    expect(screen.getByDisplayValue('10')).toBeDisabled()
    expect(screen.getByDisplayValue('Target')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove reference line' })).toBeDisabled()
    expect(screen.getByText(/reference lines are dropped on an indexed chart/i)).toBeInTheDocument()
  })

  it('disables Index to 100 under stacking instead of writing an option effectiveIndexed will ignore', () => {
    const onChange = vi.fn()
    renderWithProviders(
      <ChartEditor
        options={{ globalSeriesType: 'bar', series: { stacking: 'stack' } }}
        columns={columns}
        onChange={onChange}
      />,
    )

    const checkbox = screen.getByRole('checkbox', { name: 'Index to 100' })
    expect(checkbox).toHaveAttribute('aria-disabled', 'true')
    expect(checkbox).not.toBeChecked()
    expect(screen.getByText(/not available while stacking is on/i)).toBeInTheDocument()

    fireEvent.click(checkbox)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows a Redash column chart as Bar, with the bar-only controls', () => {
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'column' }} columns={columns} onChange={vi.fn()} />,
    )

    expect(screen.getByLabelText('Chart Type')).toHaveTextContent('Bar')
    expect(screen.getByLabelText('Stacking')).toBeInTheDocument()
  })

  it('does not write the resolved shape back over the stored type', () => {
    const onChange = vi.fn()
    renderWithProviders(
      <ChartEditor options={{ globalSeriesType: 'column' }} columns={columns} onChange={onChange} />,
    )

    expect(onChange).not.toHaveBeenCalled()
  })
})
