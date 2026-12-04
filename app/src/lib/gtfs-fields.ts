import fieldVocabulary from '@/lib/published-feed-fields.json'

export interface GtfsField {
  name: string
  required: boolean
}

export interface FieldVocabulary {
  required: string[]
  optional: string[]
}

export function fieldsFromVocabulary(vocabulary: FieldVocabulary): GtfsField[] {
  return [
    ...vocabulary.required.map((name) => ({ name, required: true })),
    ...vocabulary.optional.map((name) => ({ name, required: false })),
  ]
}

export const GTFS_FIELDS: GtfsField[] = fieldsFromVocabulary(
  fieldVocabulary['gtfs-rt'].vehicle_positions
)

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
