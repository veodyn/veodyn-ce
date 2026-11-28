import { NextRequest, NextResponse } from 'next/server'
import { REDASH_URL, redashFetch, forwardSetCookies } from '@/lib/redash-server'
import { COOKIE_SECURE_ATTR } from '@/lib/cookie-attrs'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!REDASH_URL) {
    return NextResponse.json({ message: 'REDASH_URL not configured.' }, { status: 503 })
  }

  if (!request.cookies.get('session')?.value) {
    return NextResponse.json({ message: 'Please login to continue.' }, { status: 401 })
  }

  try {
    const redashRes = await redashFetch('/api/session', {
      cookie: request.headers.get('cookie'),
    })

    if (!redashRes.ok) {
      if ([401, 403, 404].includes(redashRes.status)) {
        return NextResponse.json({ message: 'Please login to continue.' }, { status: 401 })
      }
      return NextResponse.json({ message: 'Session check failed.' }, { status: redashRes.status })
    }

    const data = await redashRes.json()
    const res = NextResponse.json(data)
    res.headers.set('Cache-Control', 'no-store')
    forwardSetCookies(redashRes, res)

    const userId = data?.user?.id
    if (userId && !request.cookies.get('redash_api_key')?.value) {
      try {
        const userRes = await redashFetch(`/api/users/${userId}`, {
          cookie: request.headers.get('cookie'),
        })
        if (userRes.ok) {
          const userData = await userRes.json()
          if (userData?.api_key) {
            res.headers.append(
              'Set-Cookie',
              `redash_api_key=${encodeURIComponent(userData.api_key)}; Path=/; Max-Age=${
                60 * 60 * 24 * 30
              }; HttpOnly; SameSite=Lax${COOKIE_SECURE_ATTR}`
            )
          }
        }
      } catch {
      }
    }
    return res
  } catch (err) {
    console.error('Session check error:', err)
    return NextResponse.json(
      { message: 'Failed to connect to authentication server.' },
      { status: 502 }
    )
  }
}
