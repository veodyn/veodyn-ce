import { GTFS_FIELDS, type GtfsField } from '@/lib/gtfs-fields'
import type { FeedStandard } from '@/types/published-feed'

export const GBFS_STATION_FIELDS: GtfsField[] = [
  { name: 'station_id', required: true },
  { name: 'name', required: true },
  { name: 'lat', required: true },
  { name: 'lon', required: true },
  { name: 'num_vehicles_available', required: true },
  { name: 'is_installed', required: true },
  { name: 'is_renting', required: true },
  { name: 'is_returning', required: true },
  { name: 'last_reported', required: true },
  { name: 'num_docks_available', required: false },
  { name: 'capacity', required: false },
  { name: 'address', required: false },
]

export const GBFS_VEHICLE_FIELDS: GtfsField[] = [
  { name: 'vehicle_id', required: true },
  { name: 'lat', required: true },
  { name: 'lon', required: true },
  { name: 'is_reserved', required: true },
  { name: 'is_disabled', required: true },
  { name: 'last_reported', required: true },
  { name: 'current_range_meters', required: false },
]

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
