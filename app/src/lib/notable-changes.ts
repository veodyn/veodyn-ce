import type { Dataset } from '@/types/catalog'

export function computeFreshestStalest(datasets: Dataset[]): {
  freshest: Dataset | null
  stalest: Dataset | null
} {
  if (datasets.length === 0) {
    return { freshest: null, stalest: null }
  }

  let freshest = datasets[0]
  let stalest = datasets[0]

  for (const dataset of datasets.slice(1)) {
    if (Date.parse(dataset.freshness.lastUpdatedAt) > Date.parse(freshest.freshness.lastUpdatedAt)) {
      freshest = dataset
    }
    if (Date.parse(dataset.freshness.lastUpdatedAt) < Date.parse(stalest.freshness.lastUpdatedAt)) {
      stalest = dataset
    }
  }

  return { freshest, stalest }
}
