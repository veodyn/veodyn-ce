import { NextResponse } from 'next/server'
import { ErrorIds } from '@/lib/errorIds'
import { readerForwardingHeaders } from '@/lib/reader-forwarding'
import { sidecarBase } from '@/app/api/published-feeds/forward'

const GTFS_RT_CONTENT_TYPE = 'application/x-protobuf'
const GBFS_CONTENT_TYPE = 'application/json'

function servedContentType(upstream: Response): string {
  const declared = upstream.headers.get('content-type') ?? ''
  return declared.split(';')[0].trim().toLowerCase() === GBFS_CONTENT_TYPE
    ? GBFS_CONTENT_TYPE
    : GTFS_RT_CONTENT_TYPE
}

function feedForwardingHeaders(request: Request): Record<string, string> {
  const headers = readerForwardingHeaders(request)
  const authorization = request.headers.get('authorization')
  if (authorization) headers.authorization = authorization
  return headers
}

function tokenQuery(request: Request): string {
  const token = new URL(request.url).searchParams.get('token')
  return token ? `?token=${encodeURIComponent(token)}` : ''
}

const NOT_FOUND = {
  error: 'feed not available',
  errorId: ErrorIds.API_NOT_FOUND,
}

const TOO_STALE_ID = 'VEODYN_PUBLIC_FEED_TOO_STALE'

async function isStaleFeedRefusal(upstream: Response): Promise<boolean> {
  try {
    const body = (await upstream.json()) as { error?: { id?: string } }
    return body?.error?.id === TOO_STALE_ID
  } catch {
    return false
  }
}

export async function forwardFeed(request: Request, path: string): Promise<NextResponse> {
  const base = sidecarBase()
  if (!base) {
    return NextResponse.json({ error: 'no sidecar URL configured' }, { status: 503 })
  }

  try {
    const upstream = await fetch(`${base}/public/feeds/${path}${tokenQuery(request)}`, {
      signal: request.signal,
      headers: feedForwardingHeaders(request),
    })
    if (upstream.status === 404) return NextResponse.json(NOT_FOUND, { status: 404 })
    if (upstream.status === 503 && (await isStaleFeedRefusal(upstream))) {
      const retryAfter = upstream.headers.get('retry-after')
      return NextResponse.json(
        { error: 'feed temporarily stale', errorId: ErrorIds.API_FEED_TOO_STALE },
        { status: 503, ...(retryAfter ? { headers: { 'retry-after': retryAfter } } : {}) }
      )
    }
    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'published feed backend failed', errorId: ErrorIds.UP_UNREACHABLE },
        { status: 502 }
      )
    }

    const bytes = await upstream.arrayBuffer()
    return new NextResponse(bytes, {
      status: 200,
      headers: { 'content-type': servedContentType(upstream) },
    })
  } catch {
    return NextResponse.json(
      { error: 'published feed backend unreachable', errorId: ErrorIds.UP_UNREACHABLE },
      { status: 502 }
    )
  }
}
