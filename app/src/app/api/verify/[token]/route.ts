import { NextResponse } from 'next/server'
import { REDASH_URL, redashFetch } from '@/lib/redash-server'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  if (!REDASH_URL) {
    return NextResponse.json({ status: 'error' }, { status: 503 })
  }

  try {
    const res = await redashFetch(`/verify/${encodeURIComponent(token)}`)
    if (res.status === 200) {
      return NextResponse.json({ status: 'verified' })
    }
    if (res.status === 400) {
      return NextResponse.json({ status: 'invalid' }, { status: 400 })
    }
    return NextResponse.json({ status: 'error' }, { status: 502 })
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 502 })
  }
}
