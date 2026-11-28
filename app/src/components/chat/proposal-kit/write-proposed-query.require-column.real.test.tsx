import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as execution from '@/services/redash/execution'
import { ErrorIds, isAppError } from '@/lib/errorIds'
import type { NewQueryProposal } from '@/types/proposal-kit'
import { useWriteProposedQuery } from './use-write-proposed-query'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))
vi.mock('@/services/redash/execution', () => ({ executeSavedQuery: vi.fn() }))

const created = vi.hoisted(() => ({ queries: [] as { name: string }[], archived: [] as number[] }))

vi.mock('@/hooks/use-queries', () => ({
  useCreateQuery: () => ({
    mutateAsync: async (vars: { name: string }) => {
      created.queries.push(vars)
      return { id: 77, name: vars.name, visualizations: [{ id: 700, type: 'TABLE' }] }
    },
    isPending: false,
  }),
}))
vi.mock('@/hooks/use-query-mutations', () => ({
  useArchiveQuery: () => ({
    mutateAsync: async (id: number) => {
      created.archived.push(id)
    },
    isPending: false,
  }),
}))
vi.mock('@/hooks/use-visualizations', () => ({
  useUpdateVisualization: () => ({ mutateAsync: async () => undefined, isPending: false }),
  useCreateVisualization: () => ({ mutateAsync: async () => ({ id: 701 }), isPending: false }),
}))

const executeSavedQuery = vi.mocked(execution.executeSavedQuery)

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const PROPOSAL: NewQueryProposal = {
  name: 'Average bikes free per hour',
  description: '',
  sql: 'SELECT toStartOfHour(captured_at) AS hour, avg(bikes_free) AS avg_free FROM stations GROUP BY hour',
  datasetTable: 'stations',
  vizChoiceId: 'table',
  vizOptions: {},
}

function resultWith(...columns: string[]) {
  return {
    data: {
      columns: columns.map((name) => ({ name, friendly_name: name, type: 'float' })),
      rows: [Object.fromEntries(columns.map((name) => [name, 1]))],
    },
  }
}

beforeEach(() => {
  created.queries = []
  created.archived = []
  executeSavedQuery.mockReset()
  executeSavedQuery.mockResolvedValue(resultWith('hour', 'avg_free') as never)
})

describe('write() with a required column', () => {
  it('returns the query when the run produced the column', async () => {
    const { result } = renderHook(() => useWriteProposedQuery(), { wrapper })

    const written = await result.current.write(PROPOSAL, 1, { requireColumn: 'avg_free' })

    expect(written.queryId).toBe(77)
    expect(executeSavedQuery).toHaveBeenCalledWith(77, { maxAge: 0 })
    expect(created.archived).toEqual([])
  })

  it('refuses when the query will not run, instead of reporting success', async () => {
    executeSavedQuery.mockRejectedValue(new Error('Unknown identifier: bikes_fre'))
    const { result } = renderHook(() => useWriteProposedQuery(), { wrapper })

    const thrown = await result.current
      .write(PROPOSAL, 1, { requireColumn: 'avg_free' })
      .catch((cause: unknown) => cause)

    expect(isAppError(thrown) && thrown.id).toBe(ErrorIds.AI_WRITTEN_QUERY_UNRUNNABLE)
    expect(created.archived).toEqual([77])
    expect(thrown instanceof Error && thrown.message).toContain('nothing was created')
  })

  it('refuses when the run produced a different column name', async () => {
    executeSavedQuery.mockResolvedValue(resultWith('hour', 'average_free') as never)
    const { result } = renderHook(() => useWriteProposedQuery(), { wrapper })

    const thrown = await result.current
      .write(PROPOSAL, 1, { requireColumn: 'avg_free' })
      .catch((cause: unknown) => cause)

    expect(isAppError(thrown) && thrown.id).toBe(ErrorIds.AI_WRITTEN_QUERY_COLUMN_MISSING)
    expect(thrown instanceof Error && thrown.message).toContain('average_free')
    expect(created.archived).toEqual([77])
  })

  it('leaves a caller that named no column alone when the run fails', async () => {
    executeSavedQuery.mockRejectedValue(new Error('warehouse busy'))
    const { result } = renderHook(() => useWriteProposedQuery(), { wrapper })

    const written = await result.current.write(PROPOSAL, 1)

    expect(written.queryId).toBe(77)
    expect(created.archived).toEqual([])
  })
})
