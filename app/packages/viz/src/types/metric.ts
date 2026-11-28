export type Direction = 'higher-is-better' | 'lower-is-better'

export type MetricStatus = 'on-track' | 'at-risk' | 'breached' | 'no-data'

export interface MetricTarget {
  value: number
  direction: Direction
}

export interface MetricThresholds {
  atRisk: number
  breached: number
}
