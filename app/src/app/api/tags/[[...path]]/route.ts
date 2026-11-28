import { NextResponse } from 'next/server'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ path?: string[] }>
}

function base(): string | null {
  const configured = env.KPI_API_URL || env.CATALOG_API_URL || env.REPORTS_API_URL
  return configured?.replace(/\/+$/, '') || null
}

function forwardHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' }
  const cookie = request.headers.get('cookie')
  if (cookie) headers.cookie = cookie
  const authorization = request.headers.get('authorization')
  if (authorization) headers.authorization = authorization
  return headers
}

function buildTarget(b: string, segments: string[], request: Request): string | null {
  if (segments.some((s) => !s || s === '.' || s === '..')) return null
  const suffix = segments.map(encodeURIComponent).join('/')
  const target = new URL(`${b}/tags${suffix ? `/${suffix}` : ''}`)
  const incoming = new URL(request.url).searchParams
  for (const [key, value] of incoming) target.searchParams.append(key, value)
  return target.toString()
}

async function relay(request: Request, context: RouteContext, method: 'GET' | 'PUT') {
  const b = base()
  if (!b) {
    return NextResponse.json(
      { error: 'veodyn-api not configured (set KPI_API_URL, CATALOG_API_URL or REPORTS_API_URL)' },
      { status: 503 }
    )
  }

  const { path } = await context.params
  const target = buildTarget(b, path ?? [], request)
  if (!target) return NextResponse.json({ error: 'invalid tag path' }, { status: 400 })

  const init: RequestInit = { method, signal: request.signal, headers: forwardHeaders(request) }
  if (method === 'PUT') {
    init.body = await request.text()
    init.headers = { ...forwardHeaders(request), 'content-type': 'application/json' }
  }

  try {
    const upstream = await fetch(target, init)
    const body = await upstream.text()
    return new NextResponse(body, {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    })
  } catch {
    return NextResponse.json({ error: 'tag backend unreachable' }, { status: 502 })
  }
}

export async function GET(request: Request, context: RouteContext) {
  return relay(request, context, 'GET')
}

export async function PUT(request: Request, context: RouteContext) {
  return relay(request, context, 'PUT')
}
