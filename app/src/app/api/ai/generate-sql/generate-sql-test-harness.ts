import { vi } from 'vitest'

export interface LoadRouteOptions {
  enabled: boolean
  endpoint?: string | null
  key?: string
  realMode?: boolean
  session?: 'valid' | 'invalid'
}

export const validPayload = {
  prompt: 'boardings by route',
  dataset: {
    table: 't',
    columns: [{ name: 'boardings', type: 'integer' }],
  },
}

export const SESSION = 'session=abc'

export const sessionValidationSignals: (AbortSignal | undefined)[] = []

export async function loadRoute(options: LoadRouteOptions) {
  vi.resetModules()
  vi.doMock('@/lib/config', () => ({
    config: {
      ai: {
        enabled: options.enabled,
        endpoint: options.endpoint ?? null,
      },
    },
  }))
  vi.doMock('@/lib/env', () => ({
    env: {
      VEODYN_AI__KEY: options.key ?? 'server-secret-key',
      NEXT_PUBLIC_REDASH_URL: options.realMode ? 'http://redash' : undefined,
    },
  }))
  vi.doMock('@/lib/redash-server', () => ({
    requireSession: vi.fn(async (cookie: string | null, signal?: AbortSignal) => {
      sessionValidationSignals.push(signal)
      return cookie && options.session !== 'invalid' ? { id: 1 } : null
    }),
  }))
  return import('./route')
}

export function request(
  payload: unknown = validPayload,
  headers: Record<string, string> = {}
): Request {
  return new Request('http://localhost/api/ai/generate-sql', {
    method: 'POST',
    headers,
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  })
}

export function authedRequest(
  payload: unknown = validPayload,
  headers: Record<string, string> = {}
): Request {
  return request(payload, { cookie: SESSION, ...headers })
}
