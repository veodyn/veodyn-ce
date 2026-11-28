import { deriveCaptureStatus } from '@/lib/capture-status'
import type { Dataset, DatasetFreshness } from '@/types/catalog'
import type { Capture } from '@/types/capture'

const SEVERITY: Record<Capture['status'], number> = { fresh: 0, stale: 1, down: 2 }

function worst(a: Capture['status'], b: Capture['status']): Capture['status'] {
  return SEVERITY[a] >= SEVERITY[b] ? a : b
}

export function resolveDatasetStatus(
  freshness: DatasetFreshness,
  captures: Capture[] | undefined,
  now: number = Date.now()
): Capture['status'] {
  const capture = freshness.captureId ? captures?.find((c) => c.id === freshness.captureId) : undefined
  if (!capture) return freshness.status

  const derived = deriveCaptureStatus({ ...capture, lastReceivedAt: freshness.lastUpdatedAt }, now)
  return worst(worst(derived, capture.status), freshness.status)
}

function sqlReadsTable(sql: string, table: string): boolean {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`).test(sql)
}

export function datasetForQueryId(
  queryId: number | null | undefined,
  datasets: Dataset[] | undefined,
  sqlByQueryId?: Map<number, string>
): Dataset | null {
  if (queryId == null || !datasets) return null

  const sql = sqlByQueryId?.get(queryId)
  if (sql) {
    const read = datasets.find((dataset) => sqlReadsTable(sql, dataset.id))
    if (read) return read
  }

  return datasets.find((dataset) => dataset.sampleQueryId === queryId) ?? null
}
