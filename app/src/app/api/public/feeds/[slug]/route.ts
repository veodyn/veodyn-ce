import { forwardFeed } from '../forward-feed'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  return forwardFeed(request, encodeURIComponent(slug))
}
