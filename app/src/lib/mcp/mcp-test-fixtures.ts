import { vi } from 'vitest'
import type { McpCredential } from '@/lib/mcp/redash-caller'

export const REDASH = 'http://redash.test'

export const CREDENTIAL: McpCredential = { apiKey: 'abc123', session: null, csrfToken: null }

export const SESSION_CREDENTIAL: McpCredential = {
  apiKey: null,
  session: 'sess-1',
  csrfToken: 'csrf-1',
}

export async function loadQueryTools(): Promise<typeof import('@/lib/mcp/query-tools')> {
  vi.resetModules()
  process.env.REDASH_URL = REDASH
  return import('@/lib/mcp/query-tools')
}

export async function loadDashboardTools(): Promise<typeof import('@/lib/mcp/dashboard-tools')> {
  vi.resetModules()
  process.env.REDASH_URL = REDASH
  return import('@/lib/mcp/dashboard-tools')
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export function mockFetchSequence(responses: Response[]) {
  const spy = vi.spyOn(globalThis, 'fetch')
  for (const response of responses) spy.mockResolvedValueOnce(response)
  return spy
}

export function fakeClock(start = 0) {
  let current = start
  return {
    now: () => current,
    sleep: async (ms: number) => {
      current += ms
    },
  }
}
