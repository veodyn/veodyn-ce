import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { mockDataSources, mockDatasets } from '@/lib/mock-data'
import { useMockDataStore } from '@/stores/mock-data-store'
import { renderWithProviders } from '@/test/utils'
import { QueryVisualPane } from './query-visual-pane'

describe('QueryVisualPane empty catalog', () => {
  beforeEach(() => useMockDataStore.setState({ datasets: [] }))
  afterEach(() => useMockDataStore.setState({ datasets: [...mockDatasets] }))

  it('says there are no datasets to build over and renders no PRO control of its own', async () => {
    const onSwitchToPro = vi.fn()
    renderWithProviders(
      <QueryVisualPane
        datasetId={null}
        onDatasetIdChange={() => {}}
        dataSources={mockDataSources}
        dataSourceId={1}
        onDataSourceIdChange={() => {}}
        onCompile={() => {}}
        onSwitchToPro={onSwitchToPro}
      />
    )

    expect(await screen.findByText(/no datasets to build over/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /pro/i })).not.toBeInTheDocument()
    expect(onSwitchToPro).not.toHaveBeenCalled()
  })
})
