import { describe, expect, it } from 'vitest'
import { datasetForQueryId, resolveDatasetStatus } from '@/lib/dataset-freshness'
import type { Dataset, DatasetFreshness } from '@/types/catalog'
import type { Capture } from '@/types/capture'

const NOW = Date.parse('2026-07-24T12:00:00Z')
const HOUR = 3_600_000

function capture(overrides: Partial<Capture> = {}): Capture {
  return {
    id: 'fleet-avl',
    name: 'Fleet AVL',
    source: 'Fleet Operations',
    cadence: 'every 1 min',
    lastReceivedAt: new Date(NOW).toISOString(),
    status: 'fresh',
    datasetCount: 1,
    ...overrides,
  }
}

function freshness(overrides: Partial<DatasetFreshness> = {}): DatasetFreshness {
  return {
    lastUpdatedAt: new Date(NOW).toISOString(),
    status: 'fresh',
    captureId: 'fleet-avl',
    ...overrides,
  }
}

function dataset(overrides: Partial<Dataset> = {}): Dataset {
  return {
    id: 'bike-share-availability',
    name: 'Bike Share Station Availability',
    description: '',
    domain: 'transit',
    schema: [],
    freshness: {
      lastUpdatedAt: '2026-07-22T05:55:00Z',
      status: 'stale',
      captureId: 'bikeshare-gbfs',
    },
    coverage: { start: '2025-01-05T00:00:00Z', end: '2026-07-22T05:55:00Z' },
    rowCount: 214_050,
    sources: [],
    tags: [],
    sampleQueryId: 42,
    origin: 'capture',
    writable: false,
    ...overrides,
  }
}

describe('resolveDatasetStatus', () => {
  it('overrules a fixture that claims Fresh three days into a one-minute cadence', () => {
    const status = resolveDatasetStatus(
      freshness({ lastUpdatedAt: new Date(NOW - 72 * HOUR).toISOString() }),
      [capture()],
      NOW
    )

    expect(status).toBe('down')
  })

  it('ages the dataset, not the capture, so a live capture does not excuse a stalled table', () => {
    const status = resolveDatasetStatus(
      freshness({ lastUpdatedAt: new Date(NOW - 72 * HOUR).toISOString() }),
      [capture({ lastReceivedAt: new Date(NOW).toISOString() })],
      NOW
    )

    expect(status).toBe('down')
  })

  it('keeps Fresh when the dataset is inside two cadence periods', () => {
    const status = resolveDatasetStatus(
      freshness({ lastUpdatedAt: new Date(NOW - 60_000).toISOString() }),
      [capture()],
      NOW
    )

    expect(status).toBe('fresh')
  })

  it('believes a dataset that reports worse than the cadence implies', () => {
    const status = resolveDatasetStatus(freshness({ status: 'stale' }), [capture()], NOW)

    expect(status).toBe('stale')
  })

  it('believes a capture that reports down even when the dataset looks current', () => {
    const status = resolveDatasetStatus(freshness({ status: 'fresh' }), [capture({ status: 'down' })], NOW)

    expect(status).toBe('down')
  })

  it('takes the worst of the three claims, not the last one checked', () => {
    const status = resolveDatasetStatus(
      freshness({ status: 'fresh', lastUpdatedAt: new Date(NOW - 5 * 60_000).toISOString() }),
      [capture({ status: 'stale' })],
      NOW
    )

    expect(status).toBe('stale')
  })

  it('falls back to the declared status when no capture backs the dataset', () => {
    expect(resolveDatasetStatus(freshness({ captureId: undefined }), [capture()], NOW)).toBe('fresh')
    expect(resolveDatasetStatus(freshness(), [], NOW)).toBe('fresh')
    expect(resolveDatasetStatus(freshness(), undefined, NOW)).toBe('fresh')
  })
})

describe('the dataset behind a saved query', () => {
  it('is found through the sample query the fixtures share', () => {
    expect(datasetForQueryId(42, [dataset()])?.id).toBe('bike-share-availability')
  })

  it('is null when no dataset reads that query', () => {
    expect(datasetForQueryId(999, [dataset()])).toBeNull()
  })

  it('is null for a caller with no query at all', () => {
    expect(datasetForQueryId(null, [dataset()])).toBeNull()
    expect(datasetForQueryId(undefined, [dataset()])).toBeNull()
  })

  it('is null before the catalog has loaded', () => {
    expect(datasetForQueryId(42, undefined)).toBeNull()
  })
})

describe('the join against real instance shapes', () => {
  const bikeshare = dataset({
    id: 'q_regional_demo_bikeshare_stations_32',
    sampleQueryId: 32,
    freshness: { lastUpdatedAt: '2026-07-22T05:55:00Z', status: 'stale', captureId: 'gbfs' },
  })
  const weather = dataset({
    id: 'q_regional_demo_environment_current_weather_31',
    sampleQueryId: 31,
    freshness: { lastUpdatedAt: '2026-08-01T05:00:00Z', status: 'fresh', captureId: 'owm' },
  })
  const sql = new Map([
    [
      44,
      'SELECT uniqExact(station_id) AS stations\nFROM historical.q_regional_demo_bikeshare_stations_32\nWHERE captured_at = (SELECT max(captured_at) FROM historical.q_regional_demo_bikeshare_stations_32)',
    ],
  ])

  it('resolves the query to the table its SQL reads', () => {
    expect(datasetForQueryId(44, [bikeshare, weather], sql)?.id).toBe(
      'q_regional_demo_bikeshare_stations_32'
    )
  })

  it('is what the id-only join could not do', () => {
    expect(datasetForQueryId(44, [bikeshare, weather])).toBeNull()
  })

  it('does not match a table whose name is a prefix of the one read', () => {
    const prefix = dataset({ id: 'q_regional_demo_bikeshare_stations_3', sampleQueryId: 3 })

    expect(datasetForQueryId(44, [prefix], sql)).toBeNull()
  })

  it('still honours the fixture join when the SQL names no known table', () => {
    expect(datasetForQueryId(42, [dataset()], new Map([[42, 'SELECT 1']]))?.id).toBe(
      'bike-share-availability'
    )
  })
})
