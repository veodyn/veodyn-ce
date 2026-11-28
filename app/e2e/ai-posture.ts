import { expect, type APIRequestContext } from '@playwright/test'

const PROBE_REQUEST = {
  prompt: 'rows by day',
  dataset: { table: 'vehicle_locations', columns: [{ name: 'device_id', type: 'String' }] },
}

export async function aiEnabledOnServer(request: APIRequestContext): Promise<boolean> {
  const response = await request.post('/api/ai/generate-sql', { data: PROBE_REQUEST })
  const status = response.status()

  if (status === 403) {
    expect(await response.json()).toMatchObject({ id: 'E_AUTH_002' })
    return false
  }
  if (status === 401) {
    expect(await response.json()).toMatchObject({ id: 'E_AUTH_001' })
    return true
  }
  throw new Error(`POST /api/ai/generate-sql answered ${status}, which is neither posture`)
}

export const SKIP_UNLESS_AI =
  'this server has ai.enabled false; run pnpm test:e2e:ai for the enabled posture'
