import { NextResponse, type NextRequest } from 'next/server'
import { AppError, ErrorIds } from './errorIds'
import {
  INTERNAL_KEY_ENDPOINTS,
  REDASH_URL,
  redashFetch,
  requirePermission,
  type InternalKeyPath,
  type RedashPermission,
} from './redash-server'

const DENIED_MESSAGE: Record<RedashPermission, string> = {
  admin: 'Admin permission required.',
  super_admin: 'Super admin permission required.',
}

export async function proxyWithInternalKey(
  request: NextRequest,
  path: InternalKeyPath
): Promise<NextResponse> {
  if (!REDASH_URL) {
    return NextResponse.json({ message: 'REDASH_URL not configured.' }, { status: 503 })
  }

  const required: RedashPermission = INTERNAL_KEY_ENDPOINTS[path]
  const session = await requirePermission(
    request.headers.get('cookie'),
    required,
    request.signal
  )
  if (!session) {
    return NextResponse.json({ message: DENIED_MESSAGE[required] }, { status: 403 })
  }

  try {
    const res = await redashFetch(path, { internalKeyFor: session, signal: request.signal })
    if (!res.ok) {
      return NextResponse.json({ message: 'Fetch failed.' }, { status: res.status })
    }
    const data = await res.json()
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    if (err instanceof AppError) {
      if (err.id === ErrorIds.CFG_ENV_MISSING) {
        return NextResponse.json(
          { message: 'The query service internal API key is not configured.' },
          { status: 503 }
        )
      }
      throw err
    }
    return NextResponse.json({ message: 'Failed to reach the query service.' }, { status: 502 })
  }
}
