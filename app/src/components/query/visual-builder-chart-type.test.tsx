import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetStores } from '@/test/utils'
import { chooseViz, restoreDatasets, seedDatasets } from './visual-builder-test-fixtures'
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

beforeEach(seedDatasets)
afterEach(() => {
  restoreDatasets()
  resetStores()
})

type User = ReturnType<typeof userEvent.setup>

async function openVisualMode(user: User) {
  renderQueryEditorPage({ aiEnabled: true })
  await user.click(await screen.findByRole('tab', { name: 'Visual' }))
  return screen.findByRole('region', { name: 'Visualization' })
}

function resultTabs(): string[] {
  const lists = screen.getAllByRole('tablist')
  const results = lists.find((list) => list.getAttribute('aria-label') !== 'Authoring mode')
  return results ? within(results).getAllByRole('tab').map((tab) => tab.textContent ?? '') : []
}

describe('Visual builder chart type', () => {
  it('lands the run in the visualization that was picked', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await chooseViz(user, 'Heatmap')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByRole('tab', { name: 'Heatmap' })

    expect(resultTabs()).toEqual(['Heatmap', 'Table'])
    expect(screen.getByRole('tab', { name: 'Heatmap' })).toHaveAttribute('aria-selected', 'true')
  })

  it('lands a picked chart shape as a chart configured for it', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await chooseViz(user, 'Bar')
    await user.click(screen.getByRole('button', { name: 'Run' }))

    await screen.findByRole('tab', { name: 'Bar' })
    expect(resultTabs()).toEqual(['Bar', 'Table'])
    expect(screen.getByRole('tab', { name: 'Bar' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText(/Failed to render visualization/i)).not.toBeInTheDocument()
  })

  it('shows the table alone when Table is the picked type', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(await screen.findByText(/Query executed successfully/i)).toBeInTheDocument()

    expect(resultTabs()).toEqual(['Table'])
  })

  it('keeps a picked chart off a run the analyst started in PRO', async () => {
    const user = userEvent.setup()
    await openVisualMode(user)

    await chooseViz(user, 'Heatmap')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(await screen.findByRole('tab', { name: 'Heatmap' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'SQL Editor' }))
    await user.click(await screen.findByRole('button', { name: 'Run' }))

    expect(await screen.findByText(/Query executed successfully/i)).toBeInTheDocument()
    expect(resultTabs()).toEqual(['Table'])
  })
})
