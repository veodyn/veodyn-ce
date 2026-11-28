import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/utils'
import {
  chooseOption,
  jsonSource,
  restoreDatasets,
  seedDatasets,
  sqlSource,
} from './visual-builder-test-fixtures'
import { QueryVisualPane } from './query-visual-pane'

const WAREHOUSE = sqlSource(1, 'Warehouse')
const OPS = sqlSource(2, 'Operational')
const REALTIME = jsonSource(3, 'Realtime API')
const SOURCES = [WAREHOUSE, OPS, REALTIME]

function TargetHarness({ startOn, onCompile }: { startOn: number; onCompile?: () => void }) {
  const [dataSourceId, setDataSourceId] = useState(startOn)

  return (
    <QueryVisualPane
      datasetId="trips-daily"
      onDatasetIdChange={() => {}}
      dataSources={SOURCES}
      dataSourceId={dataSourceId}
      onDataSourceIdChange={setDataSourceId}
      onCompile={onCompile ?? (() => {})}
      onSwitchToPro={() => {}}
    />
  )
}

describe('QueryVisualPane data source targeting', () => {
  beforeEach(seedDatasets)
  afterEach(restoreDatasets)

  it('refuses to Run against a source that does not take SQL, and says which', async () => {
    renderWithProviders(<TargetHarness startOn={REALTIME.id} />)

    const run = await screen.findByRole('button', { name: 'Run' })
    expect(run).toBeDisabled()
    expect(run).toHaveAttribute('title', 'Realtime API takes json, not SQL, so Run is off here.')
    expect(screen.getByText('Takes json, not SQL. Run is off.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Open in SQL Editor' })).toBeEnabled()
  })

  it('offers only SQL sources, plus whichever one is already selected', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TargetHarness startOn={REALTIME.id} />)

    await user.click(await screen.findByRole('combobox', { name: 'Data source' }))
    await screen.findByRole('option', { name: WAREHOUSE.name })
    const offered = screen.getAllByRole('option').map((option) => option.textContent)

    expect(offered).toEqual(['Warehouse', 'Operational', 'Realtime API'])
  })

  it('lifts the block the moment a SQL source is picked', async () => {
    const user = userEvent.setup()
    const onCompile = vi.fn()
    renderWithProviders(<TargetHarness startOn={REALTIME.id} onCompile={onCompile} />)

    await screen.findByText('Takes json, not SQL. Run is off.')
    await chooseOption(user, 'Data source', 'Warehouse')

    expect(screen.queryByText(/not SQL/)).not.toBeInTheDocument()
    const run = screen.getByRole('button', { name: 'Run' })
    expect(run).toBeEnabled()

    await user.click(run)
    expect(onCompile).toHaveBeenCalledOnce()
  })

  it('says nothing when the source speaks SQL', async () => {
    renderWithProviders(<TargetHarness startOn={WAREHOUSE.id} />)

    await screen.findByRole('region', { name: 'Visualization' })
    expect(screen.queryByText(/not SQL/)).not.toBeInTheDocument()
    const run = screen.getByRole('button', { name: 'Run' })
    expect(run).toBeEnabled()
    expect(run).not.toHaveAttribute('title')
  })
})
