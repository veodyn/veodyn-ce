import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'
import * as dashboardsService from '@/services/redash/dashboards'

const NEW_ID = 4243

const BASE = {
  id: NEW_ID,
  name: 'New Dashboard',
  slug: 'new-dashboard',
  user: { id: 1, name: 'A', email: 'a@example.com' },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  version: 1,
}

function serveCreate() {
  const created: unknown[] = []
  const updated: unknown[] = []
  server.use(
    http.post('/api/node/dashboards', async ({ request }) => {
      created.push(await request.json())
      return HttpResponse.json({ ...BASE, is_draft: true })
    }),
    http.post(`/api/node/dashboards/${NEW_ID}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      updated.push(body)
      return HttpResponse.json({ ...BASE, ...body })
    })
  )
  return { created, updated }
}

describe('dashboardsService.create', () => {
  it('follows the create with the update Redash needs to un-draft it', async () => {
    const { created, updated } = serveCreate()

    const dashboard = await dashboardsService.create({ name: 'New Dashboard' })

    expect(created).toEqual([{ name: 'New Dashboard' }])
    expect(updated).toEqual([{ is_draft: false }])
    expect(dashboard.is_draft).toBe(false)
    expect(dashboard.id).toBe(NEW_ID)
  })
})
