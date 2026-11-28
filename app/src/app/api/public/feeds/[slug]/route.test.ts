// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function load() {
  vi.resetModules()
  return import('./route')
}

function request(headers: Record<string, string> = {}, query = '') {
  return new Request(`http://localhost/api/public/feeds/vehicles-live${query}`, { headers })
}

const PROTOBUF_BYTES = new Uint8Array([0x08, 0xff, 0x01, 0x00])

describe('the public feed proxy', () => {
  it('answers 503 when no sidecar is configured', async () => {
    vi.stubEnv('CATALOG_API_URL', '')
    vi.stubEnv('KPI_API_URL', '')
    vi.stubEnv('REPORTS_API_URL', '')
    const { GET } = await load()

    const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(res.status).toBe(503)
  })

  it('serves the raw bytes unchanged, with the protobuf content type', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(PROTOBUF_BYTES, {
          status: 200,
          headers: { 'content-type': 'application/x-protobuf' },
        })
      )
    )
    const { GET } = await load()

    const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })
    const body = new Uint8Array(await res.arrayBuffer())

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/x-protobuf')
    expect(Array.from(body)).toEqual(Array.from(PROTOBUF_BYTES))
  })

  it('forwards the reader-presented Authorization header but never their session cookie', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(PROTOBUF_BYTES, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { GET } = await load()

    await GET(
      request({ cookie: 'session=someone-elses-session', authorization: 'Bearer feed-token' }),
      { params: Promise.resolve({ slug: 'vehicles-live' }) }
    )

    const sent = new Headers(fetchMock.mock.calls[0]?.[1]?.headers)
    expect(sent.get('cookie')).toBeNull()
    expect(sent.get('authorization')).toBe('Bearer feed-token')
  })

  it('sends no Authorization header when the reader presented none', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(PROTOBUF_BYTES, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { GET } = await load()

    await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('authorization')).toBeNull()
  })

  it('passes the token query parameter through to the sidecar', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(PROTOBUF_BYTES, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { GET } = await load()

    await GET(request({}, '?token=a+b%2Fc'), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(fetchMock.mock.calls[0][0]).toBe('http://sidecar:8000/public/feeds/vehicles-live?token=a%20b%2Fc')
  })

  it('asks for the bare address when no token was presented', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(PROTOBUF_BYTES, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { GET } = await load()

    await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(fetchMock.mock.calls[0][0]).toBe('http://sidecar:8000/public/feeds/vehicles-live')
  })

  it('forwards no other query parameter the caller invents', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(PROTOBUF_BYTES, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { GET } = await load()

    await GET(request({}, '?token=t&limit=9'), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(fetchMock.mock.calls[0][0]).toBe('http://sidecar:8000/public/feeds/vehicles-live?token=t')
  })

  it.each([404])(
    'answers a plain 404 for upstream %i without repeating its body',
    async (status) => {
      vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(JSON.stringify({ error: { id: 'PUBLIC_FEED_NOT_FOUND', message: "no public feed at 'x'" } }), {
            status,
            headers: { 'content-type': 'application/json' },
          })
        )
      )
      const { GET } = await load()

      const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })
      const body = await res.json()

      expect(res.status).toBe(404)
      expect(JSON.stringify(body)).not.toContain('PUBLIC_FEED_NOT_FOUND')
      expect(JSON.stringify(body)).not.toContain('no public feed at')
    }
  )

  it('passes a stale-feed 503 through with its Retry-After', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { id: 'VEODYN_PUBLIC_FEED_TOO_STALE' } }), {
            status: 503,
            headers: { 'retry-after': '300' },
          })
      )
    )
    const { GET } = await load()

    const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('300')
    expect(JSON.stringify(await res.json())).not.toContain('VEODYN_PUBLIC_FEED_TOO_STALE')
  })

  it.each([
    ['an ingress HTML body', 'text/html', '<html>503 Service Unavailable</html>'],
    ['some other JSON refusal', 'application/json', JSON.stringify({ error: { id: 'SOMETHING_ELSE' } })],
  ])('folds a 503 that is not a stale feed (%s) into 502', async (_label, type, body) => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status: 503, headers: { 'content-type': type } }))
    )
    const { GET } = await load()

    const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(res.status).toBe(502)
    expect(res.headers.get('retry-after')).toBeNull()
  })

  it.each([500, 429])(
    'answers 502 for upstream %i, so an outage does not read as a missing feed',
    async (status) => {
      vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
      vi.stubGlobal('fetch', vi.fn(async () => new Response('upstream detail', { status })))
      const { GET } = await load()

      const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

      expect(res.status).toBe(502)
      expect(JSON.stringify(await res.json())).not.toContain('upstream detail')
    }
  )

  it('answers 502 when the sidecar is unreachable', async () => {
    vi.stubEnv('CATALOG_API_URL', 'http://sidecar:8000')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      })
    )
    const { GET } = await load()

    const res = await GET(request(), { params: Promise.resolve({ slug: 'vehicles-live' }) })

    expect(res.status).toBe(502)
  })
})
