export interface GtfsField {
  name: string
  required: boolean
}

export const GTFS_FIELDS: GtfsField[] = [
  { name: 'vehicle_id', required: true },
  { name: 'latitude', required: true },
  { name: 'longitude', required: true },
  { name: 'trip_id', required: false },
  { name: 'route_id', required: false },
  { name: 'bearing', required: false },
  { name: 'speed', required: false },
  { name: 'timestamp', required: false },
]

export const REQUIRED_GTFS_FIELDS = GTFS_FIELDS.filter((field) => field.required).map((f) => f.name)

export function toColumnMap(
  fields: GtfsField[],
  selection: Record<string, string | null>
): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    const column = selection[field.name]
    if (column) map[field.name] = column
  }
  return map
}

export function missingRequired(
  fields: GtfsField[],
  selection: Record<string, string | null>
): string[] {
  return fields.filter((field) => field.required && !selection[field.name]).map((f) => f.name)
}
