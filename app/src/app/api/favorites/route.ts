import { NextResponse } from 'next/server'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

function base(): string | null {
  const url = env.KPI_API_URL || env.REPORTS_API_URL
  return url?.replace(/\/+$/, '') || null
}

function forwardHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' }
  const cookie = request.headers.get('cookie')
  if (cookie) headers.cookie = cookie
  const authorization = request.headers.get('authorization')
  if (authorization) headers.authorization = authorization
  return headers
}

export async function GET(request: Request) {
  const b = base()
  if (!b) return NextResponse.json({ error: 'KPI_API_URL not configured' }, { status: 503 })
  try {
    const upstream = await fetch(`${b}/favorites`, {
      signal: request.signal,
      headers: forwardHeaders(request),
    })
    const body = await upstream.text()
    return new NextResponse(body, {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    })
  } catch {
    return NextResponse.json({ error: 'kpi backend unreachable' }, { status: 502 })
  }
}
