export interface Capture {
  id: string
  name: string
  source: string
  cadence: string
  cadenceSource?: 'declared' | 'schedule' | 'none'
  expectedIntervalSeconds?: number | null
  alertId?: number | null
  lastReceivedAt: string
  status: 'fresh' | 'stale' | 'down'
  datasetCount: number
}
