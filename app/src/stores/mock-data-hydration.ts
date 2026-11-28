import { assembleMockData } from '@/features/mock-contributions'
import type { FeatureDescriptor } from '@/features/types'
import { USE_REAL_API } from '@/services/redash/config'

export interface HydratableStore<S extends object> {
  getState: () => S
  getInitialState: () => S
  setState: (patch: Partial<S>) => void
}

let contributedLast: Record<string, unknown[]> = {}

function applyContributions<S extends object>(
  store: HydratableStore<S>,
  contributed: Record<string, unknown[]>
): void {
  const declaredNow = store.getState() as Record<string, unknown>
  const seededAtBuild = store.getInitialState() as Record<string, unknown>
  const patch: Record<string, unknown[]> = {}
  for (const [collection, rows] of Object.entries(contributed)) {
    if (!Array.isArray(declaredNow[collection])) continue
    const seededRows = seededAtBuild[collection]
    patch[collection] = Array.isArray(seededRows) ? [...seededRows, ...rows] : rows
  }
  if (Object.keys(patch).length === 0) return
  store.setState(patch as Partial<S>)
}

export function hydrateMockData<S extends object>(
  store: HydratableStore<S>,
  registry?: Record<string, FeatureDescriptor>
): Promise<void> {
  if (USE_REAL_API) return Promise.resolve()

  return assembleMockData(registry).then((contributed) => {
    contributedLast = contributed
    applyContributions(store, contributed)
  })
}

export function reapplyMockData<S extends object>(store: HydratableStore<S>): void {
  applyContributions(store, contributedLast)
}

export function storeCollections(state: object): readonly unknown[][] {
  return Object.values(state).filter((value): value is unknown[] => Array.isArray(value))
}
