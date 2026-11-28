import { AppError, ErrorIds } from '@/lib/errorIds'
import { FEATURES } from './generated-registry'
import { featureList } from './index'
import type { FeatureDescriptor, MockDataFactory } from './types'

type MockContributor = FeatureDescriptor & { mockData: MockDataFactory }

function contributorsIn(registry: Record<string, FeatureDescriptor>): MockContributor[] {
  return featureList(registry).filter(
    (feature): feature is MockContributor => feature.mockData !== undefined
  )
}

export async function assembleMockData(
  registry: Record<string, FeatureDescriptor> = FEATURES
): Promise<Record<string, unknown[]>> {
  const contributors = contributorsIn(registry)
  const settled = await Promise.allSettled(contributors.map((feature) => feature.mockData()))

  const merged: Record<string, unknown[]> = {}
  settled.forEach((result, index) => {
    if (result.status !== 'fulfilled') {
      const error = new AppError(
        ErrorIds.MOCK_DATA_UNAVAILABLE,
        "A feature's mock fixtures could not be loaded; its collections start empty",
        { feature: contributors[index].id, reason: String(result.reason) }
      )
      console.error(error.toLogLine())
      return
    }
    for (const [collection, rows] of Object.entries(result.value)) {
      merged[collection] = [...(merged[collection] ?? []), ...rows]
    }
  })
  return merged
}
