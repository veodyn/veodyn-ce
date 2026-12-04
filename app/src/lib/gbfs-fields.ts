import { GTFS_FIELDS, fieldsFromVocabulary, type GtfsField } from '@/lib/gtfs-fields'
import fieldVocabulary from '@/lib/published-feed-fields.json'
import type { FeedStandard } from '@/types/published-feed'

export const GBFS_STATION_FIELDS: GtfsField[] = fieldsFromVocabulary(fieldVocabulary.gbfs.stations)

export const GBFS_VEHICLE_FIELDS: GtfsField[] = fieldsFromVocabulary(fieldVocabulary.gbfs.vehicles)

export const SYSTEM_INFO_FIELDS: Record<string, string[]> = {
  '2.3': ['system_id', 'language', 'name', 'timezone'],
  '3.0': ['system_id', 'language', 'name', 'timezone', 'opening_hours', 'feed_contact_email'],
}

export function fieldsFor(standard: FeedStandard, entity?: string): GtfsField[] {
  if (standard !== 'gbfs') return GTFS_FIELDS
  return entity === 'vehicles' ? GBFS_VEHICLE_FIELDS : GBFS_STATION_FIELDS
}

export function systemFieldsFor(version: string): string[] {
  return SYSTEM_INFO_FIELDS[version] ?? SYSTEM_INFO_FIELDS['2.3']
}
