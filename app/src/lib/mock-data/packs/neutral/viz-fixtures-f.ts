import type { MockQuery } from '../types/query-types'
import type { MockQueryResult } from '../types/query-results'
import type { MockDashboardWidget } from '../types/dashboard-types'

const ANALYST = { id: 2, name: 'Jane Analyst', email: 'jane@example.com' }

const KPI_HISTORY_OPTIONS = {
  timeColumn: 'measured_at',
  valueColumn: 'on_time_pct',
  unit: '%',
  target: { value: 90, direction: 'higher-is-better' },
  thresholds: { atRisk: 88, breached: 82 },
}

const ON_TIME_READINGS = [
  91.4, 90.8, 89.6, 87.9, 85.2, 81.4, 79.8, 82.6, 85.9, 88.1, 89.4, 90.2, 91.1, 92.3,
]

const FIRST_READING_DAY = 5

function readingAt(day: number): string {
  return `2026-03-${String(FIRST_READING_DAY + day).padStart(2, '0')}T06:00:00Z`
}

export const vizQueriesF: MockQuery[] = [
  {
    id: 21,
    name: 'Service On-Time Performance History',
    description: 'Daily share of rail departures within the on-time window',
    query: `SELECT toStartOfDay(departed_at) AS measured_at,
       round(100 * countIf(delay_seconds <= 300) / count(), 1) AS on_time_pct
FROM rail_departures
WHERE departed_at >= today() - 14
GROUP BY measured_at
ORDER BY measured_at;`,
    data_source_id: 1,
    schedule: { interval: 86400, time: '06:00', day_of_week: null, until: null },
    tags: ['rail', 'reliability'],
    is_archived: false,
    is_draft: false,
    is_favorite: false,
    is_safe: true,
    can_edit: true,
    user: ANALYST,
    last_modified_by: ANALYST,
    visualizations: [
      {
        id: 62,
        type: 'KPI_HISTORY',
        name: 'On-Time Performance vs Target',
        description: '',
        options: KPI_HISTORY_OPTIONS,
        created_at: '2026-04-02T09:30:00Z',
        updated_at: '2026-04-02T09:30:00Z',
      },
    ],
    latest_query_data_id: 121,
    options: { parameters: [] },
    created_at: '2026-04-02T09:30:00Z',
    updated_at: '2026-04-02T09:30:00Z',
    retrieved_at: '2026-04-02T09:30:00Z',
    runtime: 0.198,
  },
]

export const vizQueryResultsF: Record<number, MockQueryResult> = {
  121: {
    id: 121,
    query_hash: 'hash_121',
    query: 'SELECT toStartOfDay(departed_at) AS measured_at, round(...) AS on_time_pct...',
    data: {
      columns: [
        { name: 'measured_at', friendly_name: 'Measured At', type: 'datetime' },
        { name: 'on_time_pct', friendly_name: 'On Time (%)', type: 'float' },
      ],
      rows: ON_TIME_READINGS.map((onTimePct, day) => ({
        measured_at: readingAt(day),
        on_time_pct: onTimePct,
      })),
    },
    data_source_id: 1,
    runtime: 0.198,
    retrieved_at: '2026-04-02T09:30:00Z',
  },
}

export const vizGalleryWidgetsF: MockDashboardWidget[] = [
  {
    id: 62,
    dashboard_id: 5,
    visualization: {
      id: 62,
      query: { id: 21 },
      type: 'KPI_HISTORY',
      name: 'On-Time Performance vs Target',
      description: '',
      options: KPI_HISTORY_OPTIONS,
    },
    width: 1,
    options: { position: { col: 0, row: 50, sizeX: 3, sizeY: 10 } },
  },
]
