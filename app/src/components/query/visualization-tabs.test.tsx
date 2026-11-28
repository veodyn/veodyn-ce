import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderWithProviders } from '@/test/utils'
import { useMockDataStore } from '@/stores/mock-data-store'
import { Toaster } from '@/components/ui/sonner'
import { mockQueries, type MockVisualization } from '@/lib/mock-data'
import { VisualizationTabs } from './visualization-tabs'

vi.mock('@veodyn/viz/components/visualizations/visualization-renderer', () => ({
  VisualizationRenderer: ({ visualization }: { visualization: MockVisualization }) => (
    <div data-testid="viz">{visualization.name}</div>
  ),
}))

vi.mock('@veodyn/viz/components/query/query-result-table', () => ({
  QueryResultTable: () => <div data-testid="viz">table panel</div>,
}))

const chartViz: MockVisualization = {
  id: 1,
  type: 'CHART',
  name: 'Chart View',
  description: '',
  options: { globalSeriesType: 'bar', columnMapping: { a: 'x' } },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const counterViz: MockVisualization = {
  id: 3,
  type: 'COUNTER',
  name: 'Counter View',
  description: '',
  options: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const tableViz: MockVisualization = {
  id: 2,
  type: 'TABLE',
  name: 'Table View',
  description: '',
  options: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const queryResult = {
  data: {
    columns: [{ name: 'a', friendly_name: 'A', type: 'string' }],
    rows: [{ a: 'x' }],
  },
}

const SAVED_QUERY_ID = 1

function savedVisualizations(): MockVisualization[] {
  const query = useMockDataStore.getState().queries.find((q) => q.id === SAVED_QUERY_ID)
  if (!query) throw new Error(`mock query ${SAVED_QUERY_ID} is missing`)
  return query.visualizations
}

function handDown(visualizations: MockVisualization[]) {
  return (
    <VisualizationTabs
      visualizations={visualizations}
      queryResult={queryResult}
      queryId={SAVED_QUERY_ID}
    />
  )
}

afterEach(() => {
  useMockDataStore.setState({ queries: structuredClone(mockQueries) })
})

describe('VisualizationTabs', () => {
  it('wires a tabpanel per visualization and switches on tab click', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} />
    )

    expect(screen.getByRole('tab', { name: 'Chart View' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Table View' })).toBeInTheDocument()

    expect(screen.getByRole('tabpanel')).toBeInTheDocument()
    expect(screen.getByTestId('viz')).toHaveTextContent('Chart View')

    await user.click(screen.getByRole('tab', { name: 'Table View' }))

    expect(screen.getByTestId('viz')).toHaveTextContent('table panel')
  })

  it('offers a named edit control on the active visualization', () => {
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} queryId={5} />
    )

    expect(screen.getByRole('button', { name: 'Edit Chart View' })).toBeInTheDocument()
  })

  it('opens the editor on a double-click of the tab', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} queryId={5} />
    )

    await user.dblClick(screen.getByRole('tab', { name: 'Chart View' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens the editor on the visualization whose pencil was clicked', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} queryId={5} />
    )

    await user.click(screen.getByRole('button', { name: 'Edit Chart View' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Edit Chart View')
    expect(screen.getByDisplayValue('Chart View')).toBeInTheDocument()
    await screen.findByText('Chart Type')
    expect(dialog).toHaveTextContent('Chart Type')
    expect(screen.getAllByRole('combobox')[1]).toHaveTextContent('Bar')
  })

  it('does not carry state from one editor visit into the next', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, counterViz]} queryResult={queryResult} queryId={5} />
    )

    await user.click(screen.getByRole('button', { name: 'Edit Chart View' }))
    await user.clear(screen.getByDisplayValue('Chart View'))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('tab', { name: 'Counter View' }))
    await user.click(screen.getByRole('button', { name: 'Edit Counter View' }))

    expect(screen.getByDisplayValue('Counter View')).toBeInTheDocument()
  })

  it('offers no actions on the synthetic tabs of an ad hoc run', async () => {
    const user = userEvent.setup()
    const adhocChart = { ...chartViz, id: -1 }
    const adhocTable = { ...tableViz, id: 0 }
    renderWithProviders(
      <VisualizationTabs
        visualizations={[adhocChart, adhocTable]}
        queryResult={queryResult}
        queryId={5}
        isQuerySafe
      />
    )

    expect(screen.queryByRole('button', { name: `Edit ${adhocChart.name}` })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Publish ${adhocChart.name}` })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `More options for ${adhocChart.name}` })
    ).not.toBeInTheDocument()
    await user.dblClick(screen.getByRole('tab', { name: adhocChart.name }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add visualization' })).toBeInTheDocument()
  })

  it('asks before deleting, naming the visualization', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} queryId={5} />
    )

    await user.click(screen.getByRole('button', { name: 'More options for Chart View' }))
    await user.click(await screen.findByText('Delete'))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(/delete visualization\?/i)
    expect(dialog).toHaveTextContent('Chart View')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('tab', { name: 'Chart View' })).toBeInTheDocument()
  })

  it('falls back to the first visualization when the active one is removed', async () => {
    const user = userEvent.setup()
    const { rerender } = renderWithProviders(
      <VisualizationTabs visualizations={[chartViz, tableViz]} queryResult={queryResult} />
    )

    await user.click(screen.getByRole('tab', { name: 'Table View' }))
    expect(screen.getByTestId('viz')).toHaveTextContent('table panel')

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    rerender(
      <QueryClientProvider client={queryClient}>
        <VisualizationTabs visualizations={[chartViz]} queryResult={queryResult} />
      </QueryClientProvider>
    )

    expect(screen.getByRole('tabpanel')).toBeInTheDocument()
    expect(screen.getByTestId('viz')).toHaveTextContent('Chart View')
  })

  it('selects the visualization it just created', async () => {
    const user = userEvent.setup()
    const { rerender } = renderWithProviders(handDown(savedVisualizations()))

    await user.click(screen.getByRole('button', { name: 'Add visualization' }))
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Fresh Chart')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(savedVisualizations().some((v) => v.name === 'Fresh Chart')).toBe(true)
    )
    rerender(handDown(savedVisualizations()))

    const tab = await screen.findByRole('tab', { name: 'Fresh Chart' })
    expect(tab).toHaveAttribute('aria-selected', 'true')
  })

  it('says so when the visualization could not be created', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <>
        <VisualizationTabs
          visualizations={[chartViz, tableViz]}
          queryResult={queryResult}
          queryId={9999}
        />
        <Toaster />
      </>
    )

    await user.click(screen.getByRole('button', { name: 'Add visualization' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/could not (be )?(create|add)/i)
    )
  })
})
