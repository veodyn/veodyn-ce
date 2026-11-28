import { NextResponse } from 'next/server'
import { forwardPublicVisualization } from '@/app/api/public/forward-public-visualization'
import { PUBLIC_CORS_HEADERS } from './cors'

export const dynamic = 'force-dynamic'

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS })
}

export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  return forwardPublicVisualization(request, `/api/visualizations/public/${encodeURIComponent(token)}`)
}
