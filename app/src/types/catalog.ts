export interface DatasetColumn {
  name: string
  type: string
  description?: string
}

export interface DatasetFreshness {
  lastUpdatedAt: string
  status: 'fresh' | 'stale'
  captureId?: string
}

export interface DatasetCoverage {
  start: string
  end: string
}

export interface Dataset {
  id: string
  name: string
  description: string
  domain: string | null
  schema: DatasetColumn[]
  freshness: DatasetFreshness
  coverage: DatasetCoverage
  rowCount: number
  sources: string[]
  tags: string[]
  sampleQueryId: number | null
  origin: string
  writable: boolean
}

export interface HubCounter {
  label: string
  value: number
  unit?: string
  delta?: number
  deltaUnit?: string
  queryId?: number
  kpiId?: string
}

export interface DomainHub {
  key: string
  label: string
  icon?: string
  datasetIds: string[]
  dashboardIds: number[]
  counters: HubCounter[]
}
