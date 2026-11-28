import { FEATURES } from './generated-registry'
import { featureList } from './index'
import type { FeatureDescriptor } from './types'

export const REDASH_FAVORITE_TYPES = ['queries', 'dashboards'] as const

export type RedashFavoriteType = (typeof REDASH_FAVORITE_TYPES)[number]

export function isRedashFavoriteType(type: string): type is RedashFavoriteType {
  return (REDASH_FAVORITE_TYPES as readonly string[]).includes(type)
}

export function favoritableKinds(
  registry: Record<string, FeatureDescriptor> = FEATURES
): string[] {
  return featureList(registry)
    .filter((feature) => feature.slots?.['favorites.section'] !== undefined)
    .map((feature) => feature.searchType?.type)
    .filter((kind): kind is string => kind !== undefined)
}
