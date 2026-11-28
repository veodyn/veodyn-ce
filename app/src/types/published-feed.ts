export interface PublishFinding {
  ruleId: string
  severity: string
  title: string
  locator: string
  occurrenceCount: number
}

export interface PublishAttempt {
  attemptId: number
  bindingRevision: number
  queryResultId: number | null
  decision: 'published' | 'blocked' | 'failed'
  reason: string
  findings: PublishFinding[]
  enabledRules: string[]
  isCurrent: boolean
  createdAt: string
}

export type FeedStandard = 'gtfs-rt' | 'gbfs'

export interface PublishedFeedInput {
  slug: string
  queryId: number | null
  standard: FeedStandard
  version: string
  entity: string
  staticGtfsRef: string | null
  systemInfo: Record<string, string> | null
  sourceColumn: string | null
  columnMap: Record<string, string>
  onError: 'block' | 'last_good'
  lastGoodMaxAgeSeconds: number | null
  retireOnFailure: boolean
  visibility: 'private' | 'public'
}

export interface PublishedFeed extends PublishedFeedInput {
  revision: number
  bindingState: string
}

export interface EntityNeeds {
  query: boolean
  staticReference: boolean
  columnMap: boolean
  retirementOnFailure: boolean
}

export interface StandardCapability {
  standard: string
  versions: string[]
  entities: string[]
  entityNeeds: Record<string, EntityNeeds>
  timezones: string[]
}

export interface FeedCapabilities {
  standards: StandardCapability[]
}
