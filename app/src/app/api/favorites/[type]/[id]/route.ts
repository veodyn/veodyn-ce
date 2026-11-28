import { NextResponse } from 'next/server'
import { favoritableKinds } from '@/features/favorite-kinds'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

const TYPES = new Set(favoritableKinds())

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

async function relay(
  request: Request,
  ctx: { params: Promise<{ type: string; id: string }> },
  method: 'POST' | 'DELETE'
) {
  const b = base()
  if (!b) return NextResponse.json({ error: 'KPI_API_URL not configured' }, { status: 503 })
  const { type, id } = await ctx.params
  if (!TYPES.has(type)) {
    return NextResponse.json({ error: 'unknown favorite type' }, { status: 400 })
  }
  try {
    const upstream = await fetch(
      `${b}/favorites/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      { method, signal: request.signal, headers: forwardHeaders(request) }
    )
    if (upstream.status === 204) return new NextResponse(null, { status: 204 })
    const body = await upstream.text()
    return new NextResponse(body, {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    })
  } catch {
    return NextResponse.json({ error: 'kpi backend unreachable' }, { status: 502 })
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ type: string; id: string }> }) {
  return relay(request, ctx, 'POST')
}

export async function DELETE(request: Request, ctx: { params: Promise<{ type: string; id: string }> }) {
  return relay(request, ctx, 'DELETE')
}
