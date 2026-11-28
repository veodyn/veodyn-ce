import { NextResponse } from 'next/server'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

function forwardedHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' }
  const cookie = request.headers.get('cookie')
  if (cookie) headers.cookie = cookie
  const authorization = request.headers.get('authorization')
  if (authorization) headers.authorization = authorization
  return headers
}

async function forward(request: Request, path: string, init?: RequestInit) {
  const base = env.CATALOG_API_URL?.replace(/\/+$/, '')
  if (!base) {
    return NextResponse.json({ error: 'CATALOG_API_URL not configured' }, { status: 503 })
  }

  try {
    const upstream = await fetch(`${base}${path}`, {
      ...init,
      signal: request.signal,
      headers: { ...forwardedHeaders(request), ...(init?.headers as Record<string, string>) },
    })
    const body = await upstream.text()
    if (upstream.status === 204 || body === '') {
      return new NextResponse(null, { status: upstream.status })
    }
    return new NextResponse(body, {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    })
  } catch {
    return NextResponse.json({ error: 'catalog backend unreachable' }, { status: 502 })
  }
}

export async function GET(request: Request) {
  return forward(request, '/captures')
}

export async function PUT(request: Request) {
  const params = new URL(request.url).searchParams
  const captureId = params.get('captureId')
  if (!captureId) {
    return NextResponse.json({ error: 'captureId is required' }, { status: 400 })
  }
  const resource = params.get('resource') === 'alert' ? 'alert' : 'expectation'
  const body = await request.text()
  return forward(request, `/captures/${encodeURIComponent(captureId)}/${resource}`, {
    method: 'PUT',
    body,
    headers: { 'content-type': 'application/json' },
  })
}
