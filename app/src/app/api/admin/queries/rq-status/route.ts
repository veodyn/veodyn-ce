import type { NextRequest } from 'next/server'
import { proxyWithInternalKey } from '@/lib/redash-admin-proxy'

export const dynamic = 'force-dynamic'

export function GET(request: NextRequest) {
  return proxyWithInternalKey(request, '/api/admin/queries/rq_status')
}
