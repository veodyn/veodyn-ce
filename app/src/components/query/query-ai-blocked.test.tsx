import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import { renderWithProviders } from '@/test/utils'
import { QueryAiPromptBar } from './query-ai-authoring'
import { sqlGenerationBlockedReason } from './query-ai-model'
import type { MockDataSource } from '@/lib/mock-data'

const DOCS_TREE = [
  { name: '1. feeds > params', columns: [{ name: '(no params)', type: 'String' }] },
  { name: '2. station_information > returns', columns: [{ name: 'station_id', type: 'String' }] },
]

const TABLES = [{ name: 'historical.stations', columns: [{ name: 'lat', type: 'Float64' }] }]

function source(over: Partial<MockDataSource> = {}): MockDataSource {
  return {
    id: 1,
    name: 'Regional GBFS Bikeshare',
    type: 'json',
    syntax: 'json',
    paused: 0,
    pause_reason: null,
    options: {},
    groups: {},
    created_at: '',
    view_only: false,
    ...over,
  }
}

describe('sqlGenerationBlockedReason', () => {
  it('blocks a source that does not take SQL, and says what it takes', () => {
    const reason = sqlGenerationBlockedReason(source(), { table: 'anything', columns: [] })

    expect(reason).toContain('takes json, not SQL')
    expect(reason).toContain('Regional GBFS Bikeshare')
  })

  it('blocks a schema entry that is documentation rather than a table', () => {
    const reason = sqlGenerationBlockedReason(source({ syntax: 'sql' }), {
      table: '1. feeds > params',
      columns: [],
    })

    expect(reason).toContain('not a table SQL can read')
  })

  it('allows a SQL source with a real table', () => {
    expect(
      sqlGenerationBlockedReason(source({ syntax: 'sql' }), {
        table: 'historical.stations',
        columns: [],
      })
    ).toBeNull()
  })

  it('allows a source whose syntax is not known yet', () => {
    expect(
      sqlGenerationBlockedReason(
        { name: 'Unknown', syntax: undefined },
        { table: 'historical.stations', columns: [] }
      )
    ).toBeNull()
    expect(
      sqlGenerationBlockedReason(
        { name: 'Unknown', syntax: null },
        { table: 'historical.stations', columns: [] }
      )
    ).toBeNull()
  })

  it('allows an empty grounding, which is a data source still loading', () => {
    expect(sqlGenerationBlockedReason(null, { table: '', columns: [] })).toBeNull()
  })
})

function renderBar(dataSource: MockDataSource | null, schema = DOCS_TREE) {
  renderWithProviders(
    <ConfigProvider value={{ ...toClientConfig(NEUTRAL_CONFIG), ai: { enabled: true } }}>
      <QueryAiPromptBar
        schema={schema}
        currentSql=""
        onGenerated={vi.fn()}
        dataSource={dataSource}
      />
    </ConfigProvider>
  )
}

describe('the prompt bar on a source it cannot generate for', () => {
  it('says why, and takes no prompt', async () => {
    renderBar(source())

    const input = await screen.findByRole('textbox', { name: 'Generate SQL with AI' })
    expect(input).toBeDisabled()
    expect(screen.getByRole('button', { name: /Generate draft/ })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(/takes json, not SQL/)
    expect(screen.queryByText(/AI is unavailable/)).not.toBeInTheDocument()
  })

  it('is a working bar again on a SQL source with real tables', async () => {
    renderBar(source({ syntax: 'sql', name: 'DE Historical' }), TABLES)

    expect(await screen.findByRole('textbox', { name: 'Generate SQL with AI' })).toBeEnabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
