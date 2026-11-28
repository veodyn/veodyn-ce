import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'
import { resetStores } from '@/test/utils'
import type { GenerateSqlRequest } from '@/types/ai'
import { aiDatasetFromSchema } from './query-ai-model'
import { renderQueryEditorPage } from './query-editor-page-test-fixtures'

vi.stubEnv('NEXT_PUBLIC_REDASH_URL', 'http://redash.test')

const createThread = vi.hoisted(() => vi.fn())
const push = vi.hoisted(() => vi.fn())
vi.mock('@/services/ai/chat-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/ai/chat-client')>()),
  createThread,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

vi.mock('./query-editor', () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
    <textarea
      aria-label="SQL editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}))

afterEach(resetStores)

function editorPane(): HTMLElement {
  const pane = document.getElementById('query-editor-container')
  if (pane === null) throw new Error('query editor pane is missing')
  return pane
}

describe('QueryEditorPage with AI disabled', () => {
  it('renders the manual editor with no AI affordance and no extra chrome', async () => {
    renderQueryEditorPage({ aiEnabled: false })

    expect(await screen.findByLabelText('SQL editor')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Save/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Format' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search schema...')).toBeInTheDocument()

    expect(screen.queryByRole('textbox', { name: 'Generate SQL with AI' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: 'Authoring mode' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Visual' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'SQL Editor' })).not.toBeInTheDocument()
    expect(screen.queryByText('Visual builder')).not.toBeInTheDocument()

    const rows = Array.from(editorPane().children)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContainElement(screen.getByRole('button', { name: 'Run' }))
    expect(rows[1]).toContainElement(screen.getByLabelText('SQL editor'))
    expect(rows[1]).toContainElement(screen.getByRole('separator'))
  })

  it('exposes the editor splitter as a keyboard-operable separator that actually moves the split', async () => {
    const offsetHeight = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockReturnValue(300)

    try {
      const user = userEvent.setup()
      renderQueryEditorPage({ aiEnabled: false })

      const handle = await screen.findByRole('separator')
      handle.focus()
      expect(handle).toHaveFocus()

      const before = handle.getAttribute('aria-valuenow')
      expect(before).not.toBeNull()

      await user.keyboard('{ArrowUp}')

      const after = handle.getAttribute('aria-valuenow')
      expect(after).not.toBeNull()
      expect(after).not.toBe(before)
    } finally {
      offsetHeight.mockRestore()
    }
  })

  it('still edits SQL by hand and never calls the AI route', async () => {
    const user = userEvent.setup()
    let aiRequests = 0
    server.use(
      http.post('/api/ai/generate-sql', () => {
        aiRequests += 1
        return HttpResponse.json({ sql: 'SELECT 1', rationale: 'Unexpected request.' })
      })
    )
    renderQueryEditorPage({ aiEnabled: false })

    const editor = await screen.findByLabelText('SQL editor')
    await user.type(editor, 'SELECT 1')

    expect(editor).toHaveValue('SELECT 1')
    expect(screen.getByRole('button', { name: 'Save *' })).toBeEnabled()
    expect(aiRequests).toBe(0)
  })
})

describe('QueryEditorPage with AI enabled', () => {
  it('mounts the prompt bar and the mode toggle above the editor', async () => {
    renderQueryEditorPage({ aiEnabled: true })

    const prompt = await screen.findByRole('textbox', { name: 'Generate SQL with AI' })
    const editor = screen.getByLabelText('SQL editor')
    expect(screen.getByRole('tablist', { name: 'Authoring mode' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Visual' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'SQL Editor' })).toBeInTheDocument()

    expect(editorPane()).toContainElement(prompt)
    expect(prompt.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('puts generated SQL in the editor, grounded on the schema, without running it', async () => {
    const user = userEvent.setup()
    let received: GenerateSqlRequest | undefined
    server.use(
      http.post('/api/ai/generate-sql', async ({ request }) => {
        received = (await request.json()) as GenerateSqlRequest
        return HttpResponse.json({
          sql: 'SELECT device_id FROM vehicle_locations',
          rationale: 'Lists the vehicles reporting locations.',
        })
      })
    )
    renderQueryEditorPage({ aiEnabled: true })

    await user.type(
      await screen.findByLabelText('SQL editor'),
      'select * from vehicle_locations'
    )
    await user.type(
      await screen.findByRole('textbox', { name: 'Generate SQL with AI' }),
      'Which vehicles report locations'
    )
    await user.click(screen.getByRole('button', { name: 'Generate draft' }))

    expect(await screen.findByText('Lists the vehicles reporting locations.')).toBeVisible()
    expect(screen.getByLabelText('SQL editor')).toHaveValue(
      'SELECT device_id FROM vehicle_locations'
    )
    expect(received?.dataset.table).toBe('vehicle_locations')
    expect(received?.dataset.columns.map((column) => column.name)).toContain('device_id')

    expect(screen.queryByText('Running query...')).not.toBeInTheDocument()
    expect(screen.queryByText(/mock/i)).not.toBeInTheDocument()
  })

  it('asks which table rather than generating against a guess', async () => {
    renderQueryEditorPage({ aiEnabled: true })

    expect(await screen.findByText(/name the one you want in the editor/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate draft' })).toBeDisabled()
  })

  it('offers Create with AI from both authoring surfaces', async () => {
    const user = userEvent.setup()
    renderQueryEditorPage({ aiEnabled: true })

    const button = await screen.findByRole('button', { name: 'Create with AI' })
    expect(editorPane()).not.toContainElement(button)

    await user.click(screen.getByRole('tab', { name: 'Visual' }))
    expect(await screen.findByText('Visual builder')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Generate SQL with AI' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create with AI' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create with AI' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/chat?about=new&newKind=query'))
    expect(createThread).not.toHaveBeenCalled()
  })
})

describe('aiDatasetFromSchema', () => {
  const schema = [
    { name: 'trips', columns: [{ name: 'route', type: 'String' }] },
    { name: 'stops', columns: [{ name: 'stop_id', type: 'String' }] },
  ]

  it('grounds on nothing rather than guessing when the SQL names no table', () => {
    expect(aiDatasetFromSchema(schema, '')).toEqual({ table: '', columns: [] })
  })

  it('grounds on the one real table when a source has only one', () => {
    const single = [
      { name: 'historical._catalog', columns: [{ name: 'table_name', type: 'String' }] },
      { name: 'historical.trips', columns: [{ name: 'route', type: 'String' }] },
    ]

    expect(aiDatasetFromSchema(single, '').table).toBe('historical.trips')
  })

  it('never grounds on a catalog table by itself', () => {
    const onlyMeta = [{ name: 'historical._catalog', columns: [] }]

    expect(aiDatasetFromSchema(onlyMeta, '')).toEqual({ table: '', columns: [] })
  })

  it('grounds on the table the current SQL names', () => {
    expect(aiDatasetFromSchema(schema, 'select * from STOPS limit 1').table).toBe('stops')
  })

  it('does not match a table name inside a longer identifier', () => {
    expect(aiDatasetFromSchema(schema, 'SELECT * FROM stops_archive').table).toBe('')
  })

  it('returns an empty grounding when the data source has no schema', () => {
    expect(aiDatasetFromSchema([], 'SELECT 1')).toEqual({ table: '', columns: [] })
  })
})
