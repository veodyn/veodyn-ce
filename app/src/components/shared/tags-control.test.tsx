import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TagsControl } from './tags-control'

describe('TagsControl', () => {
  it('links a read-only chip to everything sharing the tag', () => {
    render(<TagsControl tags={['rail-history']} />)

    const chip = screen.getByRole('link', { name: 'Search for everything tagged rail-history' })
    expect(chip).toHaveAttribute('href', '/search?tag=rail-history')
  })

  it('does not let a chip click reach the row around it', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()

    render(

      <div onClick={onRowClick}>
        <TagsControl tags={['rail']} />
      </div>
    )

    await user.click(screen.getByRole('link', { name: /tagged rail/ }))

    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('keeps an editable chip inert so it cannot fight the remove button', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<TagsControl tags={['rail']} editable onChange={onChange} />)

    expect(screen.queryByRole('link')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove tag rail' }))
    expect(onChange).toHaveBeenCalledWith([])
  })

  it('gives the remove and add-tag buttons a visible focus ring', () => {
    render(<TagsControl tags={['rail']} editable onChange={() => {}} />)

    const removeButton = screen.getByRole('button', { name: 'Remove tag rail' })
    const addButton = screen.getByRole('button', { name: 'Add Tag' })

    expect(removeButton.className).toMatch(/focus-visible:/)
    expect(addButton.className).toMatch(/focus-visible:/)
  })
})

describe('TagsControl and reserved tags', () => {
  it('hides a reserved tag from the read-only chip list', () => {
    render(<TagsControl tags={['domain:transit', 'rail']} />)

    expect(screen.getByRole('link', { name: /tagged rail/ })).toBeInTheDocument()
    expect(screen.queryByText('domain:transit')).not.toBeInTheDocument()
  })

  it('hides a reserved tag from the editable chip list, remove button and all', () => {
    render(<TagsControl tags={['domain:transit', 'rail']} editable onChange={() => {}} />)

    expect(screen.getByRole('button', { name: 'Remove tag rail' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Remove tag domain:transit' })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('domain:transit')).not.toBeInTheDocument()
  })

  it('keeps the hidden reserved tag in the array it hands back', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<TagsControl tags={['domain:transit', 'rail']} editable onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Remove tag rail' }))

    expect(onChange).toHaveBeenCalledWith(['domain:transit'])
  })
})

describe('TagsControl adding a tag', () => {
  async function startAdding(props: Partial<Parameters<typeof TagsControl>[0]> = {}) {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TagsControl tags={[]} editable onChange={onChange} {...props} />)
    await user.click(screen.getByRole('button', { name: 'Add Tag' }))
    return { user, onChange }
  }

  it('hands back the normalized value, not what was typed', async () => {
    const { user, onChange } = await startAdding()
    await user.keyboard('  Rail   Ridership  {Enter}')

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['rail ridership'])
  })

  it('normalizes text typed fresh while suggestions are available', async () => {
    const { user, onChange } = await startAdding({ suggestions: [{ name: 'metro', count: 9 }] })
    await user.keyboard('Rail{Enter}')

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['rail'])
  })

  it('stores a picked vocabulary tag exactly as the vocabulary spells it', async () => {
    const { user, onChange } = await startAdding({
      suggestions: [{ name: 'Rail', count: 4 }],
    })
    await user.keyboard('rai{ArrowDown}{Enter}')

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['Rail'])
  })

  it('keeps the vocabulary spelling when the pointer does the picking', async () => {
    const { user, onChange } = await startAdding({
      suggestions: [{ name: 'Air Quality', count: 2 }],
    })
    await user.keyboard('air')
    await user.click(screen.getByRole('option', { name: /Air Quality/ }))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['Air Quality'])
  })

  it('normalizes the create-new row even though it is picked from the list', async () => {
    const { user, onChange } = await startAdding({
      suggestions: [{ name: 'rail', count: 4 }],
    })
    await user.keyboard('  Ferry  {ArrowDown}{Enter}')

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['ferry'])
  })

  it('appends to the tags already there rather than replacing them', async () => {
    const { user, onChange } = await startAdding({ tags: ['metro'] })
    await user.keyboard('rail{Enter}')

    expect(onChange).toHaveBeenCalledWith(['metro', 'rail'])
  })

  it('does nothing when the normalized value is already on the object', async () => {
    const { user, onChange } = await startAdding({ tags: ['rail'] })
    await user.keyboard('  RAIL {Enter}')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('is a no-op when the object carries the tag under another casing', async () => {
    const { user, onChange } = await startAdding({
      tags: ['Rail'],
      suggestions: [{ name: 'Rail', count: 4 }],
    })
    await user.keyboard('rail')

    expect(screen.queryAllByRole('option')).toHaveLength(0)

    await user.keyboard('{Enter}')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does nothing when the value is only whitespace', async () => {
    const { user, onChange } = await startAdding()
    await user.keyboard('   {Enter}')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('refuses a typed reserved tag inline instead of writing it', async () => {
    const { user, onChange } = await startAdding()
    await user.keyboard('domain:rail{Enter}')

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes the input on Escape without writing', async () => {
    const { user, onChange } = await startAdding()
    await user.keyboard('rail{Escape}')

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Add Tag' })).toBeInTheDocument()
  })

  it('does not suggest a tag the object already carries', async () => {
    const { user } = await startAdding({
      tags: ['rail'],
      suggestions: [
        { name: 'rail', count: 4 },
        { name: 'ridership', count: 2 },
      ],
    })
    await user.keyboard('r')

    const names = screen.queryAllByRole('option').map((o) => o.textContent)
    expect(names).toContain('ridership2')
    expect(names.some((n) => n?.startsWith('rail'))).toBe(false)
  })

  it('offers no add affordance at all when it is not editable', () => {
    render(<TagsControl tags={['rail']} suggestions={[{ name: 'metro', count: 1 }]} />)

    expect(screen.queryByRole('button', { name: 'Add Tag' })).not.toBeInTheDocument()
  })
})
