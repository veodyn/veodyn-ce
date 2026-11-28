import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockDataSources } from '@/lib/mock-data'
import { resetStores } from '@/test/utils'
import { chooseOption, restoreDatasets, seedDatasets } from './visual-builder-test-fixtures'
import { renderQueryEditorPage } from './query-editor-page-test-fixtures'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock('./query-editor', () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
    <textarea
      aria-label="SQL editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}))

const TRIPS_SQL = 'SELECT *\nFROM trips_daily\nLIMIT 100'

beforeEach(seedDatasets)
afterEach(() => {
  restoreDatasets()
  resetStores()
})

async function openVisualMode(user: ReturnType<typeof userEvent.setup>) {
  renderQueryEditorPage({ aiEnabled: true })
  await user.click(await screen.findByRole('tab', { name: 'Visual' }))
  return screen.findByRole('region', { name: 'Visualization' })
}

describe('QueryEditorPage Visual/PRO toggle', () => {
  it('opens the Visual builder from PRO, and the top PRO tab goes straight back', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    expect(screen.getByText('Visual builder')).toBeInTheDocument()
    expect(screen.queryByLabelText('SQL editor')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))

    expect(screen.queryByText(/This is one way/)).not.toBeInTheDocument()
    expect(await screen.findByLabelText('SQL editor')).toBeInTheDocument()
    expect(screen.queryByText('Visual builder')).not.toBeInTheDocument()
  })

  it('lets the analyst pick which catalog dataset the builder composes over', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    expect(screen.getByRole('combobox', { name: 'Dataset' })).toHaveTextContent('Trips Daily')

    await chooseOption(user, 'Dataset', 'Bare Daily')

    expect(await screen.findByText(/no column metadata/i)).toBeInTheDocument()
  })

  it('runs the compiled SQL from the builder and stays in Visual', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(await screen.findByText('Running query...')).toBeInTheDocument()
    expect(await screen.findByText(/Query executed successfully/i)).toBeInTheDocument()

    expect(screen.getByText('Visual builder')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Visual' })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('does not mount the prompt bar or the PRO editor controls in Visual mode', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    expect(await screen.findByRole('textbox', { name: 'Generate SQL with AI' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Format' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Visual' }))

    expect(screen.queryByRole('textbox', { name: 'Generate SQL with AI' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Format' })).not.toBeInTheDocument()

    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('hands the SQL to PRO and leaves the door open behind it', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'Open in SQL Editor' }))

    expect(screen.getByLabelText('SQL editor')).toHaveValue(TRIPS_SQL)
    expect(screen.getByRole('button', { name: 'Save *' })).toBeEnabled()

    const visualTab = screen.getByRole('tab', { name: 'Visual' })
    expect(visualTab).not.toHaveAttribute('aria-disabled', 'true')
    await user.click(visualTab)
    expect(await screen.findByText('Visual builder')).toBeInTheDocument()
    expect(screen.queryByLabelText('SQL editor')).not.toBeInTheDocument()
  })

  it('keeps the mode toggle out of the column it switches', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    const column = () => document.getElementById('query-editor-container')
    const tablist = () => screen.getByRole('tablist', { name: 'Authoring mode' })

    expect(await screen.findByLabelText('SQL editor')).toBeInTheDocument()
    expect(column()).toBeInTheDocument()
    expect(column()).not.toContainElement(tablist())
    const row = tablist().parentElement

    await user.click(screen.getByRole('tab', { name: 'Visual' }))

    expect(await screen.findByText('Visual builder')).toBeInTheDocument()
    expect(column()).toBeInTheDocument()
    expect(column()).not.toContainElement(tablist())
    expect(tablist().parentElement).toBe(row)
  })

  it('the top PRO tab is a round trip too', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))

    expect(screen.getByLabelText('SQL editor')).toHaveValue(TRIPS_SQL)

    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    expect(await screen.findByText('Visual builder')).toBeInTheDocument()
    expect(screen.queryByLabelText('SQL editor')).not.toBeInTheDocument()
  })

  it('carries the field picks across the round trip', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'service_date' }))

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    const composed = ((await screen.findByLabelText('SQL editor')) as HTMLTextAreaElement).value
    expect(composed).toContain('service_date')

    await user.click(screen.getByRole('tab', { name: 'Visual' }))

    expect(await screen.findByRole('button', { name: 'service_date' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    expect(((await screen.findByLabelText('SQL editor')) as HTMLTextAreaElement).value).toBe(
      composed
    )
  })

  it('keeps hand-written PRO SQL without announcing it in Visual', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    await user.type(await screen.findByLabelText('SQL editor'), 'SELECT hand_written FROM elsewhere')
    await user.click(screen.getByRole('tab', { name: 'Visual' }))

    await screen.findByText('Visual builder')
    expect(screen.queryByText(/PRO holds SQL/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    expect(screen.getByLabelText('SQL editor')).toHaveValue('SELECT hand_written FROM elsewhere')
  })

  it('leaves hand-written SQL alone even after composing a query in Visual', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    const typed = 'SELECT hand_written FROM elsewhere'
    await user.type(await screen.findByLabelText('SQL editor'), typed)
    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    await user.click(await screen.findByRole('button', { name: 'service_date' }))

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    expect(screen.getByLabelText('SQL editor')).toHaveValue(typed)

    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    await user.click(await screen.findByRole('button', { name: 'Open in SQL Editor' }))
    expect(screen.getByLabelText('SQL editor')).toHaveValue(
      'SELECT service_date\nFROM trips_daily\nLIMIT 100'
    )
  })

  it('leaves the schema tree behind when Visual mode opens', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    expect(await screen.findByPlaceholderText('Search schema...')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Visual' }))

    expect(screen.queryByPlaceholderText('Search schema...')).not.toBeInTheDocument()
  })

  it('keeps the data source reachable in Visual mode, since Run executes against it', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    expect(screen.getAllByRole('combobox', { name: 'Data source' })).toHaveLength(1)
    const other = mockDataSources[1].name
    await chooseOption(user, 'Data source', other)

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    expect(screen.getByRole('combobox', { name: 'Data source' })).toHaveTextContent(other)
  })

  it('does not hand a previous dataset SQL to PRO after switching datasets', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'service_date' }))
    expect(screen.getByRole('combobox', { name: 'Dataset' })).toHaveTextContent('Trips Daily')

    await chooseOption(user, 'Dataset', 'Joined Daily')
    await user.click(screen.getByRole('button', { name: 'Open in SQL Editor' }))

    const handedOff = (screen.getByLabelText('SQL editor') as HTMLTextAreaElement).value
    expect(handedOff).toContain('joined_daily')
    expect(handedOff).not.toContain('trips_daily')
  })

  it('does not leak the previous dataset SQL through the top PRO tab either', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'service_date' }))
    expect(screen.getByRole('combobox', { name: 'Dataset' })).toHaveTextContent('Trips Daily')

    await chooseOption(user, 'Dataset', 'Nine Bad Slug')
    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))

    const handedOff = (await screen.findByLabelText('SQL editor')) as HTMLTextAreaElement
    expect(handedOff.value).not.toContain('trips_daily')
  })
})
