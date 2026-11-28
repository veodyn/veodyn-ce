import { redashApi, ApiError } from '@/services/api-client'
import type { MockDestination } from '@/lib/mock-data'

interface RedashDestination {
  id: number
  name: string
  type: string
  icon?: string
  options?: Record<string, unknown>
}

export interface RedashDestinationType {
  type: string
  name: string
  icon?: string
  configuration_schema: Record<string, unknown>
}

export interface DestinationUpdate {
  name: string
  type: string
  options: Record<string, unknown>
}

function normalizeDestination(raw: RedashDestination): MockDestination {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type,
    options: raw.options ?? {},
    created_at: '',
  }
}

export async function list(): Promise<MockDestination[]> {
  const raw = await redashApi.get<RedashDestination[]>('destinations')
  return raw.map(normalizeDestination)
}

export async function get(id: number): Promise<MockDestination | null> {
  try {
    return normalizeDestination(
      await redashApi.get<RedashDestination>(`destinations/${id}`)
    )
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export function listTypes() {
  return redashApi.get<RedashDestinationType[]>('destinations/types')
}

export async function create(data: DestinationUpdate): Promise<MockDestination> {
  return normalizeDestination(await redashApi.post<RedashDestination>('destinations', data))
}

export async function update(id: number, data: DestinationUpdate): Promise<MockDestination> {
  return normalizeDestination(
    await redashApi.post<RedashDestination>(`destinations/${id}`, data)
  )
}

export async function remove(id: number): Promise<void> {
  await redashApi.delete(`destinations/${id}`)
}
