import { NextRequest, NextResponse } from 'next/server'
import { REDASH_URL, redashFetch } from '@/lib/redash-server'
import { COOKIE_SECURE } from '@/lib/cookie-attrs'
import { clearAiTokenCookie } from '@/lib/ai-token'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  if (REDASH_URL) {
    try {
      await redashFetch('/logout', { cookie: request.headers.get('cookie') })
    } catch {
    }
  }

  const res = NextResponse.json({ message: 'Logged out.' })
  const expire = { path: '/', sameSite: 'lax', secure: COOKIE_SECURE, maxAge: 0 } as const
  res.cookies.set('session', '', { ...expire, httpOnly: true })
  res.cookies.set('csrf_token', '', { ...expire, httpOnly: false })
  res.cookies.set('redash_api_key', '', { ...expire, httpOnly: true })
  clearAiTokenCookie(res)
  return res
}
