import type { EntityNeeds, FeedCapabilities, FeedStandard } from '@/types/published-feed'

export const DEFAULT_ENTITY_BY_STANDARD: Record<FeedStandard, string> = {
  'gtfs-rt': 'vehicle_positions',
  gbfs: 'stations',
}

export interface EntitySelection {
  isPicker: boolean
  entity: string
  options: string[]
}

export function fallbackEntityNeeds(standard: FeedStandard): EntityNeeds {
  return {
    query: true,
    staticReference: standard === 'gtfs-rt',
    columnMap: true,
    retirementOnFailure: false,
  }
}

export function resolveEntityNeeds(
  entityNeeds: Record<string, EntityNeeds> | undefined,
  entity: string,
  standard: FeedStandard
): EntityNeeds {
  return entityNeeds?.[entity] ?? fallbackEntityNeeds(standard)
}

export function standardRegistering(
  capabilities: FeedCapabilities | undefined,
  entity: string | undefined
): FeedStandard | null {
  if (capabilities === undefined || entity === undefined) return null
  const owner = capabilities.standards.find((entry) => entry.entities.includes(entity))?.standard
  return owner === 'gtfs-rt' || owner === 'gbfs' ? owner : null
}

export function resolveEntitySelection(
  registeredEntities: string[] | undefined,
  initialEntity: string | undefined,
  pickedEntity: string | null,
  standard: FeedStandard
): EntitySelection {
  if (registeredEntities !== undefined && registeredEntities.length > 1) {
    const picked = pickedEntity !== null && registeredEntities.includes(pickedEntity) ? pickedEntity : null
    const entity = picked ?? initialEntity ?? registeredEntities[0]
    return { isPicker: true, entity, options: registeredEntities }
  }
  const entity = initialEntity ?? registeredEntities?.[0] ?? DEFAULT_ENTITY_BY_STANDARD[standard]
  return { isPicker: false, entity, options: registeredEntities ?? [entity] }
}
