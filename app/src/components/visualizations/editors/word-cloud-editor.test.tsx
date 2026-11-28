import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import { WordCloudEditor } from './word-cloud-editor'
import type { QueryResultColumn } from '@/lib/mock-data'

afterEach(() => resetStores())

const columns: QueryResultColumn[] = [
  { name: 'tweet', friendly_name: 'Tweet', type: 'string' },
  { name: 'hits', friendly_name: 'Hits', type: 'integer' },
]

function ControlledWordCloudEditor({
  initial = {},
  onChange,
}: {
  initial?: Record<string, unknown>
  onChange: (options: Record<string, unknown>) => void
}) {
  const [options, setOptions] = useState<Record<string, unknown>>(initial)
  return (
    <WordCloudEditor
      options={options}
      columns={columns}
      onChange={(next) => {
        onChange(next)
        setOptions(next)
      }}
    />
  )
}

describe('WordCloudEditor', () => {
  it('shows the options it was given', () => {
    renderWithProviders(
      <WordCloudEditor
        options={{ column: 'tweet', frequenciesColumn: 'hits', wordLengthLimit: { min: 3 } }}
        columns={columns}
        onChange={vi.fn()}
      />
    )

    const [columnTrigger, frequenciesTrigger] = screen.getAllByRole('combobox')
    expect(columnTrigger).toHaveTextContent('tweet')
    expect(frequenciesTrigger).toHaveTextContent('hits')

    expect(screen.getByLabelText('Min characters')).toHaveValue(3)
    expect(screen.getByLabelText('Max characters')).toHaveValue(null)
  })

  it('writes the picked text column as `column`', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(<ControlledWordCloudEditor onChange={onChange} />)

    const [columnTrigger] = screen.getAllByRole('combobox')
    await user.click(columnTrigger)
    await user.click(await screen.findByRole('option', { name: 'tweet' }))

    expect(onChange).toHaveBeenLastCalledWith({ column: 'tweet' })
  })

  it('removes frequenciesColumn entirely when it is cleared, rather than writing an empty string', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(<ControlledWordCloudEditor initial={{ column: 'tweet' }} onChange={onChange} />)

    const [, frequenciesTrigger] = screen.getAllByRole('combobox')
    await user.click(frequenciesTrigger)
    await user.click(await screen.findByRole('option', { name: 'hits' }))
    expect(onChange).toHaveBeenLastCalledWith({ column: 'tweet', frequenciesColumn: 'hits' })

    await user.click(frequenciesTrigger)
    await user.click(await screen.findByRole('option', { name: 'None (count words in the text)' }))

    expect(onChange).toHaveBeenLastCalledWith({ column: 'tweet' })
    const cleared = onChange.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(cleared).toStrictEqual({ column: 'tweet' })
    expect(Object.keys(cleared)).toEqual(['column'])
  })

  it('nests a word length bound under wordLengthLimit and drops the object when the bound is emptied', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    renderWithProviders(<ControlledWordCloudEditor onChange={onChange} />)

    const minCharacters = screen.getByLabelText('Min characters')
    await user.type(minCharacters, '3')
    expect(onChange).toHaveBeenLastCalledWith({ wordLengthLimit: { min: 3 } })

    await user.clear(minCharacters)
    const cleared = onChange.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(cleared).toStrictEqual({})
  })
})
