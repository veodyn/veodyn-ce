import { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { list } = vi.hoisted(() => ({ list: vi.fn() }))

vi.mock('@/services/redash/annotations', () => ({
  ANNOTATIONS_SUPPORTED: false,
  list,
  create: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

import { useAnnotations } from './use-annotations'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('useAnnotations where no annotations backend exists', () => {
  it('asks the backend nothing and resolves empty', async () => {
    const { result } = renderHook(() => useAnnotations(1), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
    expect(list).not.toHaveBeenCalled()
  })
})
