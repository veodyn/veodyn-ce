import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { mockDatasets, type MockDataSource } from '@/lib/mock-data'
import { useMockDataStore } from '@/stores/mock-data-store'
import type { Dataset } from '@/types/catalog'

type User = ReturnType<typeof userEvent.setup>

function fixture(id: string, name: string, schema: Dataset['schema']): Dataset {
  return {
    id,
    name,
    description: `${name} fixture`,
    domain: null,
    schema,
    freshness: { lastUpdatedAt: '2026-07-22T06:00:00Z', status: 'fresh' },
    coverage: { start: '2026-01-01T00:00:00Z', end: '2026-07-22T00:00:00Z' },
    rowCount: 1000,
    sources: ['Fixture'],
    tags: [],
    sampleQueryId: null,
    origin: 'capture',
    writable: false,
  }
}

export const TRIPS = fixture('trips-daily', 'Trips Daily', [
  { name: 'service_date', type: 'date' },
  { name: 'line', type: 'string' },
  { name: 'trips', type: 'integer' },
  { name: 'avg_delay', type: 'float' },
])
export const TRIPS_TABLE = 'trips_daily'

export const JOINED = fixture('joined-daily', 'Joined Daily', [
  { name: 'line', type: 'string' },
  { name: 'weather_daily.condition', type: 'string' },
  { name: 'trips', type: 'integer' },
])

export const NO_COLUMNS = fixture('bare-daily', 'Bare Daily', [])

export const BAD_SLUG = fixture('9-bad-slug', 'Nine Bad Slug', [
  { name: 'line', type: 'string' },
])

export function seedDatasets() {
  useMockDataStore.setState({ datasets: [TRIPS, JOINED, NO_COLUMNS, BAD_SLUG] })
}

export function restoreDatasets() {
  useMockDataStore.setState({ datasets: [...mockDatasets] })
}

export function sqlSource(id: number, name: string): MockDataSource {
  return {
    id,
    name,
    type: 'clickhouse',
    syntax: 'sql',
    paused: 0,
    pause_reason: null,
    options: {},
    groups: {},
    created_at: '2026-01-01T00:00:00Z',
    view_only: false,
  }
}

export function jsonSource(id: number, name: string): MockDataSource {
  return { ...sqlSource(id, name), type: 'metrocloudalliance', syntax: 'json' }
}

export async function chooseOption(user: User, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

export async function chooseViz(user: User, label: string) {
  await user.click(screen.getByRole('radio', { name: label }))
}

export function publishedSql(onCompiledSqlChange: { mock: { calls: unknown[][] } }): string {
  const calls = onCompiledSqlChange.mock.calls
  return (calls.at(-1)?.[0] as string | null | undefined) ?? ''
}

export async function composedSql(
  user: User,
  onCompile: { mock: { calls: unknown[][] } }
): Promise<string> {
  const run = screen.getByRole('button', { name: 'Run' })
  if ((run as HTMLButtonElement).disabled) return ''
  await user.click(run)
  return (onCompile.mock.calls.at(-1)?.[0] as string | undefined) ?? ''
}

export function buttonNames(): string[] {
  return screen
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent ?? '')
}
