export { FEATURES } from './generated-registry'
import { FEATURES } from './generated-registry'

export type { FeatureDescriptor, FeatureNavRow, FeatureRoute, FeatureSearchType, NavSectionId } from './types'
import type { FeatureDescriptor, FeatureNavRow, FeatureRoute, FeatureSearchType, NavSectionId } from './types'
import type { ClientConfig } from '@/lib/config-schema'

type Registry = Record<string, FeatureDescriptor>

const switchedOn = new WeakMap<Registry, Map<string, Registry>>()

export function enabledFeatures(config: ClientConfig, registry: Registry = FEATURES): Registry {
  const off = featureList(registry)
    .filter((feature) => feature.enabled !== undefined && !feature.enabled(config))
    .map((feature) => feature.id)
  if (off.length === 0) return registry

  const key = off.join('\0')
  let byKey = switchedOn.get(registry)
  if (!byKey) {
    byKey = new Map()
    switchedOn.set(registry, byKey)
  }
  const cached = byKey.get(key)
  if (cached) return cached

  const built = Object.fromEntries(
    Object.entries(registry).filter(([, feature]) => !off.includes(feature.id))
  )
  byKey.set(key, built)
  return built
}

export function featureList(registry: Record<string, FeatureDescriptor> = FEATURES): FeatureDescriptor[] {
  return Object.keys(registry)
    .sort()
    .map((key) => registry[key])
}

export function hasFeature(id: string, registry: Record<string, FeatureDescriptor> = FEATURES): boolean {
  return Object.hasOwn(registry, id)
}

export function installsNoFeaturePackages(registry: Record<string, FeatureDescriptor> = FEATURES): boolean {
  return featureList(registry).length === 0
}

export function featureNavRows(
  section: NavSectionId,
  registry: Record<string, FeatureDescriptor> = FEATURES
): FeatureNavRow[] {
  return featureList(registry).flatMap((feature) => feature.nav.filter((row) => row.section === section))
}

export function featureSearchTypes(registry: Record<string, FeatureDescriptor> = FEATURES): FeatureSearchType[] {
  return featureList(registry)
    .map((feature) => feature.searchType)
    .filter((searchType): searchType is FeatureSearchType => searchType !== undefined)
}

export function featureRouteFor(
  pathname: string,
  registry: Record<string, FeatureDescriptor> = FEATURES
): FeatureRoute | undefined {
  for (const feature of featureList(registry)) {
    for (const route of feature.routes) {
      if (route.pattern.test(pathname)) return route
    }
  }
  return undefined
}
