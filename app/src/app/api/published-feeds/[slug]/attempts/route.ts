import { forward } from '../../forward'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ slug: string }> }

export async function GET(request: Request, ctx: Ctx) {
  const { slug } = await ctx.params
  return forward(request, `/published-feeds/${encodeURIComponent(slug)}/attempts`)
}

export async function POST(request: Request, ctx: Ctx) {
  const { slug } = await ctx.params
  return forward(request, `/published-feeds/${encodeURIComponent(slug)}/attempts`, { method: 'POST' })
}
