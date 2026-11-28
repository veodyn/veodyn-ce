import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { NextRequest } from 'next/server'
import type { InternalKeyPath } from '@/lib/redash-server'

export const REDASH = 'https://redash.example'
export const INTERNAL_KEY = 'internal-key-abc'

export const PLAIN_ADMIN = ['admin', 'create_query', 'list_users']
export const SUPER_ADMIN = ['admin', 'super_admin']

interface FetchCall {
  url: string
  headers: Record<string, string>
}

function callsOf(spy: MockInstance<typeof fetch>): FetchCall[] {
  return spy.mock.calls.map(([input, init]) => ({
    url: String(input),
    headers: ((init?.headers ?? {}) as Record<string, string>) ?? {},
  }))
}

function stubRedash(permissions: string[] | null, upstream: unknown): MockInstance<typeof fetch> {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (String(input).endsWith('/api/session')) {
      return Promise.resolve(
        permissions === null
          ? new Response('{}', { status: 401 })
          : Response.json({ user: { id: 7, permissions } })
      )
    }
    return Promise.resolve(Response.json(upstream))
  })
}

export interface InternalKeyRouteSuite {
  label: string
  redashPath: InternalKeyPath
  routeUrl: string
  upstreamBody: unknown
  loadRoute: () => Promise<{ GET: (request: NextRequest) => Promise<Response> | Response }>
}

export function testsForInternalKeyRoute(suite: InternalKeyRouteSuite): void {
  const request = (headers: Record<string, string> = {}) => new NextRequest(suite.routeUrl, { headers })
  const upstreamCalls = (spy: MockInstance<typeof fetch>) =>
    callsOf(spy).filter((c) => !c.url.endsWith('/api/session'))

  describe(suite.label, () => {
    beforeEach(() => {
      process.env.REDASH_URL = REDASH
      process.env.REDASH_INTERNAL_API_KEY = INTERNAL_KEY
      delete process.env.REDASH_API_KEY
    })

    afterEach(() => {
      vi.restoreAllMocks()
      delete process.env.REDASH_URL
      delete process.env.REDASH_INTERNAL_API_KEY
    })

    it('refuses a plain org admin and never presents the internal key', async () => {
      const spy = stubRedash(PLAIN_ADMIN, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request({ cookie: 'session=plain-admin' }))

      expect(res.status).toBe(403)
      expect((await res.json()).message).toBe('Super admin permission required.')
      expect(upstreamCalls(spy)).toEqual([])
      expect(JSON.stringify(callsOf(spy))).not.toContain(INTERNAL_KEY)
    })

    it('serves a super admin, with the internal key and not the caller cookie', async () => {
      const spy = stubRedash(SUPER_ADMIN, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request({ cookie: 'session=super-admin' }))

      expect(res.status).toBe(200)
      expect(await res.json()).toEqual(suite.upstreamBody)
      const [upstream, ...rest] = upstreamCalls(spy)
      expect(rest).toEqual([])
      expect(upstream.url).toBe(`${REDASH}${suite.redashPath}`)
      expect(upstream.headers['Authorization']).toBe(`Key ${INTERNAL_KEY}`)
      expect(upstream.headers['Cookie']).toBeUndefined()
    })

    it('refuses a caller Redash does not recognise', async () => {
      const spy = stubRedash(null, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request({ cookie: 'session=expired' }))

      expect(res.status).toBe(403)
      expect(upstreamCalls(spy)).toEqual([])
    })

    it('refuses an anonymous caller without asking Redash anything', async () => {
      const spy = stubRedash(SUPER_ADMIN, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request())

      expect(res.status).toBe(403)
      expect(spy).not.toHaveBeenCalled()
    })

    it('answers 503 rather than reaching a backend it has no URL for', async () => {
      delete process.env.REDASH_URL
      const spy = stubRedash(SUPER_ADMIN, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request({ cookie: 'session=super-admin' }))

      expect(res.status).toBe(503)
      expect(spy).not.toHaveBeenCalled()
    })

    it('answers 503 rather than calling Redash unauthenticated when no key is configured', async () => {
      delete process.env.REDASH_INTERNAL_API_KEY
      const spy = stubRedash(SUPER_ADMIN, suite.upstreamBody)
      const { GET } = await suite.loadRoute()

      const res = await GET(request({ cookie: 'session=super-admin' }))

      expect(res.status).toBe(503)
      expect(upstreamCalls(spy)).toEqual([])
    })
  })
}
