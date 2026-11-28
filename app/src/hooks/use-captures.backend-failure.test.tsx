import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))

import { useCaptures } from './use-captures'

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('useCaptures against a configured backend', () => {
  it('surfaces a 404 as an error rather than an empty list', async () => {
    server.use(http.get('/api/captures', () => new HttpResponse(null, { status: 404 })))

    const { result } = renderHook(() => useCaptures(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })

  it('still falls back to fixtures on the 503 that means "not wired yet"', async () => {
    server.use(http.get('/api/captures', () => new HttpResponse(null, { status: 503 })))

    const { result } = renderHook(() => useCaptures(), { wrapper })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.isError).toBe(false)
    expect(result.current.data?.length).toBeGreaterThan(0)
  })
})
