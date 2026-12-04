import { NextRequest, NextResponse } from 'next/server'
import {
  isKeyedResultsPath,
  isPublicPath,
  isTextualContentType,
  safeApiPath,
  stripOwnCookies,
} from './proxy-guards'
import { COOKIE_SECURE_ATTR } from '@/lib/cookie-attrs'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

const REDASH_URL = env.REDASH_URL

function getRedashUrl(path: string[]): string | null {
  if (path.length === 1 && path[0] === 'ping') {
    return `${REDASH_URL}/ping`
  }
  const suffix = safeApiPath(path)
  if (suffix === null) return null
  return `${REDASH_URL}/api/${suffix}`
}

async function proxyRequest(
  request: NextRequest,
  params: Promise<{ path: string[] }>,
  method: string
) {
  const { path } = await params

  if (!REDASH_URL) {
    return NextResponse.json(
      { error: 'REDASH_URL not configured. Set it in .env to connect to a real query service.' },
      { status: 503 }
    )
  }

  const target = getRedashUrl(path)
  if (target === null) {
    return NextResponse.json({ message: 'Not found.' }, { status: 404 })
  }

  const url = new URL(target)

  request.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.append(key, value)
  })

  const cookieHeader = stripOwnCookies(request.headers.get('cookie') || '')

  const hasSession = !!request.cookies.get('session')?.value
  const userApiKey = request.cookies.get('redash_api_key')?.value || ''
  const authHeader = request.headers.get('authorization')
  const keyedResults = isKeyedResultsPath(request, path)
  if (!hasSession && !userApiKey && !authHeader && !keyedResults && !isPublicPath(path)) {
    return NextResponse.json({ message: 'Please login to continue.' }, { status: 401 })
  }

  const headers: Record<string, string> = {
    'Content-Type': request.headers.get('content-type') || 'application/json',
  }

  let usedApiKeyAuth = false

  if (authHeader) {
    headers['Authorization'] = authHeader
    usedApiKeyAuth = true
  } else if (userApiKey && !isPublicPath(path)) {
    headers['Authorization'] = `Key ${userApiKey}`
    usedApiKeyAuth = true
  } else {
    if (cookieHeader) {
      headers['Cookie'] = cookieHeader
    }
    const csrfToken = request.headers.get('x-csrf-token')
    if (csrfToken) {
      headers['X-CSRF-TOKEN'] = csrfToken
    }
  }

  if (keyedResults && !hasSession) {
    usedApiKeyAuth = true
  }

  const fetchOptions: RequestInit = {
    method,
    headers,
    redirect: 'manual',
  }

  if (method !== 'GET' && method !== 'HEAD') {
    try {
      const body = await request.text()
      if (body) fetchOptions.body = body
    } catch {
    }
  }

  try {
    const response = await fetch(url.toString(), fetchOptions)

    const contentType = response.headers.get('content-type') || ''
    const body: string | ArrayBuffer = isTextualContentType(contentType)
      ? await response.text()
      : await response.arrayBuffer()

    const isNullBodyStatus = [204, 205, 304].includes(response.status)
    const res = new NextResponse(isNullBodyStatus ? null : body, {
      status: response.status,
      statusText: response.statusText,
    })

    if (contentType) {
      res.headers.set('Content-Type', contentType)
    }

    const disposition = response.headers.get('content-disposition')
    if (disposition) {
      res.headers.set('Content-Disposition', disposition)
    }

    res.headers.set('Cache-Control', 'no-store')

    if (!usedApiKeyAuth) {
      const setCookies = response.headers.getSetCookie()
      for (const cookie of setCookies) {
        res.headers.append('Set-Cookie', cookie)
      }
    }

    if (
      method === 'POST' &&
      response.ok &&
      path.length === 3 &&
      path[0] === 'users' &&
      path[2] === 'regenerate_api_key'
    ) {
      const sessionCookie = request.cookies.get('session')?.value
      if (sessionCookie) {
        try {
          const sessionRes = await fetch(`${REDASH_URL}/api/session`, {
            headers: { Cookie: `session=${sessionCookie}` },
            cache: 'no-store',
          })
          if (sessionRes.ok) {
            const sessionData = await sessionRes.json()
            if (String(sessionData?.user?.id) === path[1]) {
              const newKey = JSON.parse(body as string)?.api_key
              if (newKey) {
                const maxAge = 60 * 60 * 24 * 30
                res.headers.append(
                  'Set-Cookie',
                  `redash_api_key=${encodeURIComponent(newKey)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${COOKIE_SECURE_ATTR}`
                )
              }
            }
          }
        } catch {
        }
      }
    }

    return res
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Proxy error'
    return NextResponse.json(
      { error: `Failed to reach the query service: ${message}` },
      { status: 502 }
    )
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx.params, 'GET')
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx.params, 'POST')
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx.params, 'PUT')
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx.params, 'DELETE')
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx.params, 'PATCH')
}
