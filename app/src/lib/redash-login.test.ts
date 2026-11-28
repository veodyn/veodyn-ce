// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

const THROTTLE_MESSAGE = 'Too many sign-in attempts. Try again later.'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function loadRedashFormLogin() {
  vi.stubEnv('REDASH_URL', 'https://redash.example')
  vi.resetModules()
  return (await import('./redash-login')).redashFormLogin
}

function stubRedashAnswering(loginResponse: Response) {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      new Response('<input name="csrf_token" value="csrf-123">', {
        status: 200,
        headers: { 'set-cookie': 'csrf_token=csrf-123; Path=/' },
      })
    )
    .mockResolvedValueOnce(loginResponse)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('redashFormLogin throttling', () => {
  it('turns a 429 from Redash into a 429 with the throttle message', async () => {
    stubRedashAnswering(new Response('Too many', { status: 429 }))

    const redashFormLogin = await loadRedashFormLogin()
    const res = await redashFormLogin('admin@example.com', 'secret')

    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ message: THROTTLE_MESSAGE })
  })

  it('keeps answering 401 for a wrong password', async () => {
    stubRedashAnswering(new Response('Wrong', { status: 200 }))

    const redashFormLogin = await loadRedashFormLogin()
    const res = await redashFormLogin('admin@example.com', 'secret')

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ message: 'Invalid email or password.' })
  })
})
