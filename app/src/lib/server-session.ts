import { cookies, headers } from 'next/headers'
import { REDASH_URL, redashFetch } from '@/lib/redash-server'
import { PUBLIC_ROUTE_HEADER } from '@/middleware'
import type { InitialSession, SessionPayload } from '@/stores/auth-identity'

export async function readServerSession(): Promise<InitialSession> {
  if (!process.env.NEXT_PUBLIC_REDASH_URL || !REDASH_URL) return null

  const requestHeaders = await headers()

  if (requestHeaders.get(PUBLIC_ROUTE_HEADER) === '1') return null

  const cookieStore = await cookies()
  if (!cookieStore.get('session')?.value) return { status: 'anonymous' }

  try {
    const cookieHeader = requestHeaders.get('cookie')
    const res = await redashFetch('/api/session', { cookie: cookieHeader })

    if ([401, 403, 404].includes(res.status)) return { status: 'anonymous' }
    if (!res.ok) return null

    const payload = (await res.json()) as SessionPayload
    if (typeof payload?.user?.id !== 'number') return null

    return {
      status: 'authenticated',
      payload,
      needsApiKeyHeal: !cookieStore.get('redash_api_key')?.value,
    }
  } catch {
    return null
  }
}
