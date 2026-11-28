import { forwardFeed } from '../../forward-feed'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, ctx: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await ctx.params
  return forwardFeed(request, `${encodeURIComponent(slug)}/${encodeURIComponent(file)}`)
}
