import type { MockUser } from './types/users'
import type { MockQuery } from './types/query-types'
import type { MockQueryResult } from './types/query-results'
import type { MockDashboard } from './types/dashboard-types'
import type { MockDataSource } from './types/data-sources'
import type { MockDataSourceType } from './types/data-source-types'
import type { MockAlert } from './types/alerts'
import type { MockGroup } from './types/groups'
import type { MockDestination } from './types/destinations'
import type { MockDestinationType } from './types/destination-types'
import type { MockQuerySnippet } from './types/query-snippets'
import type { SchemaTable } from './types/schema'
import type { Dataset, DomainHub } from '@/types/catalog'
import type { Annotation } from '@veodyn/viz/types/annotation'
import type { Capture } from '@/types/capture'
import type { PublishAttempt, PublishedFeed } from '@/types/published-feed'

export const mockUsers: MockUser[] = []

export const currentUser: MockUser = {
  id: -1,
  name: 'Mock mode is off in this build',
  email: '',
  profile_image_url: '',
  groups: [],
  api_key: '',
  created_at: '',
  updated_at: '',
  is_disabled: true,
  is_invitation_pending: false,
  active_at: '',
  is_email_verified: false,
  auth_type: '',
}

export const mockQueries: MockQuery[] = []
export const mockQueryResults: Record<number, MockQueryResult> = {}
export const mockDashboards: MockDashboard[] = []
export const mockDataSources: MockDataSource[] = []
export const mockDataSourceTypes: MockDataSourceType[] = []
export const mockAlerts: MockAlert[] = []
export const mockGroups: MockGroup[] = []
export const mockDestinations: MockDestination[] = []
export const mockDestinationTypes: MockDestinationType[] = []
export const mockQuerySnippets: MockQuerySnippet[] = []
export const mockSchema: Record<number, SchemaTable[]> = {}
export const mockDatasets: Dataset[] = []
export const mockDomainHubs: DomainHub[] = []
export const mockAnnotations: Annotation[] = []
export const mockCaptures: Capture[] = []
export const mockPublishedFeeds: PublishedFeed[] = []
export const mockPublishAttempts: Record<string, PublishAttempt[]> = {}
