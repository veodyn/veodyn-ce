import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'
import { TablePreviewDialog, type PreviewTarget } from './table-preview-dialog'

vi.mock('@/hooks/use-table-preview', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/use-table-preview')>(
    '@/hooks/use-table-preview'
  )
  return {
    ...actual,
    useTablePreview: () => ({
      data: {
        data: {
          columns: [
            { name: 'a', type: 'string' },
            { name: 'b', type: 'string' },
          ],
          rows: [{ a: '1', b: '2' }],
        },
        runtime: 0.02,
      },
      error: null,
      isFetching: false,
    }),
  }
})

const target: PreviewTarget = {
  dataSourceId: 1,
  table: {
    name: 'wide_table',
    columns: [
      { name: 'a', type: 'string' },
      { name: 'b', type: 'string' },
    ],
  } as PreviewTarget['table'],
}

describe('TablePreviewDialog', () => {
  it('lets a wider-than-dialog result scroll instead of clipping it', async () => {
    renderWithProviders(<TablePreviewDialog target={target} onClose={vi.fn()} />)

    const table = await screen.findByRole('table')

    const scroller = table.parentElement
    expect(scroller).toHaveClass('overflow-x-auto')

    const row = scroller?.parentElement
    expect(row).toHaveClass('flex', 'min-h-0', 'min-w-0')
    expect(row?.className).toContain('[&>div]:min-w-0')
  })
})
