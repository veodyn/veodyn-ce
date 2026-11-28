import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ClientConfig } from '@/lib/config-schema'
import type { MockDashboard } from '@/lib/mock-data'
import type { SearchSource } from '@/services/search/types'
import type { Dataset, HubCounter } from '@/types/catalog'
import type { EntityNeeds } from '@/types/published-feed'
import type { ChatDraftContribution } from './chat-draft-types'
import type { ChatToolContribution } from './chat-tool-types'

export interface MockStandardWidening {
  standard: string
  entities: string[]
  entityNeeds: Record<string, EntityNeeds>
}

export type NavSectionId = 'library' | 'monitor' | 'admin'

export interface FeatureNavRow {
  label: string
  href: string
  icon: LucideIcon
  section: NavSectionId
}

export interface FeatureSearchType {
  type: string
  label: string
  noun: string
  icon: LucideIcon
}

export type SearchSourceFactory = () => Promise<SearchSource>

export interface FeatureRoute {
  pattern: RegExp
  bareChrome?: boolean
  forcedTheme?: 'light' | 'dark'
}

export type SingleSlotId =
  | 'home.notableChanges'
  | 'home.aiDigest'
  | 'home.reviewQueue'
  | 'catalog.hubCounters'
  | 'dashboard.annotationSuggest'
  | 'dashboard.viewActions'
  | 'captures.metrics'
  | 'publishedFeed.tokenPanel'
  | 'publishedFeed.blockedAttribution'
  | 'publishedFeed.schedule'
  | 'publishedFeed.deleteNotice'
  | 'dataset.records'
  | 'dataset.headerActions'
  | 'chat.starters'

export type NavRowBadgeSlotId = `nav.rowBadge:${string}`

export type MultiSlotId = 'favorites.section' | 'profile.section'

export type SlotId = SingleSlotId | MultiSlotId | NavRowBadgeSlotId

export interface SlotProps {
  'home.notableChanges': Record<string, never>
  'home.aiDigest': Record<string, never>
  'catalog.hubCounters': { counter: HubCounter }
  'dashboard.annotationSuggest': { dashboardId: number; widgetId: number | null }
  'dashboard.viewActions': { dashboard: MockDashboard }
  'captures.metrics': { datasets: Dataset[] }
  'publishedFeed.tokenPanel': { slug: string }
  'publishedFeed.blockedAttribution': { slug: string; attemptId: number }
  'publishedFeed.schedule': { slug: string }
  'publishedFeed.deleteNotice': { slug: string }
  'favorites.section': Record<string, never>
  'profile.section': { userId: number }
  'dataset.records': { dataset: Dataset }
  'dataset.headerActions': { dataset: Dataset }
  'chat.starters': { onPick: (text: string) => void; disabled: boolean }
  'home.reviewQueue': Record<string, never>
  [key: NavRowBadgeSlotId]: Record<string, never>
}

export type SlotLoader<Id extends SlotId = SlotId> = () => Promise<{
  default: ComponentType<SlotProps[Id]>
}>

export type SlotContributions = { [Id in SlotId]?: SlotLoader<Id> }

export type MockDataFactory = () => Promise<Record<string, unknown[]>>

export interface AnonymousRoute {
  path: string
  embeddable?: boolean
}

export interface FeatureDescriptor {
  anonymousRoutes?: AnonymousRoute[]
  id: string
  enabled?: (config: ClientConfig) => boolean
  nav: FeatureNavRow[]
  searchType?: FeatureSearchType
  searchSource?: SearchSourceFactory
  slots?: SlotContributions
  chatTools?: ChatToolContribution[]
  chatDrafts?: ChatDraftContribution[]
  mockData?: MockDataFactory
  mockCapabilities?: MockStandardWidening[]
  mockSlices?: string[]
  routes: FeatureRoute[]
}
