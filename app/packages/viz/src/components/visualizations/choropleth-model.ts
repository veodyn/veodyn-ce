import type { Feature, FeatureCollection } from 'geojson'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashChoroplethOptions } from '../../services/redash/visualization-options'
import { parseGeometryCell } from './choropleth-geometry-cell'

export interface ChoroplethModel {
  featureCollection: FeatureCollection
  min: number
  max: number
  matchedCount: number
  skippedCount: number
}

interface ChoroplethColors {
  makeScale: (min: number, max: number) => (value: number) => string
  noValue: string
}

function emptyModel(skippedCount = 0): ChoroplethModel {
  return {
    featureCollection: { type: 'FeatureCollection', features: [] },
    min: 0,
    max: 0,
    matchedCount: 0,
    skippedCount,
  }
}

function numericValue(raw: unknown): number | undefined {
  if (raw == null || raw === '') return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

function domain(values: number[]): { min: number; max: number } {
  if (!values.length) return { min: 0, max: 0 }
  return { min: Math.min(...values), max: Math.max(...values) }
}

function buildFromGeometryColumn(
  options: RedashChoroplethOptions,
  data: QueryResultData,
  colors: ChoroplethColors
): ChoroplethModel {
  const { keyColumn, valueColumn, geometryColumn } = options
  if (!geometryColumn) return emptyModel()

  const regions: { geometry: NonNullable<Feature['geometry']>; key: unknown; value: number | undefined }[] = []
  let skippedCount = 0
  for (const row of data.rows) {
    const geometry = parseGeometryCell(row[geometryColumn])
    if (!geometry) {
      skippedCount += 1
      continue
    }
    regions.push({
      geometry,
      key: keyColumn ? row[keyColumn] : undefined,
      value: valueColumn ? numericValue(row[valueColumn]) : undefined,
    })
  }

  const { min, max } = domain(regions.map((region) => region.value).filter((value): value is number => value != null))
  const scale = colors.makeScale(min, max)

  let matchedCount = 0
  const features: Feature[] = regions.map(({ geometry, key, value }) => {
    const matched = value != null
    if (matched) matchedCount += 1
    return {
      type: 'Feature',
      geometry,
      properties: {
        ...(keyColumn ? { [keyColumn]: key ?? null } : {}),
        __key: key == null ? null : String(key),
        __value: matched ? value : null,
        fillColor: matched ? scale(value as number) : colors.noValue,
      },
    }
  })

  return { featureCollection: { type: 'FeatureCollection', features }, min, max, matchedCount, skippedCount }
}

export function buildChoroplethModel(
  options: RedashChoroplethOptions,
  data: QueryResultData,
  geojson: FeatureCollection,
  colors: ChoroplethColors
): ChoroplethModel {
  if (options.boundarySource === 'column') {
    return buildFromGeometryColumn(options, data, colors)
  }

  if (!geojson || !Array.isArray(geojson.features)) {
    return emptyModel()
  }

  const { keyColumn, valueColumn, targetField } = options
  const valueByKey = new Map<string, number>()

  if (keyColumn && valueColumn) {
    for (const row of data.rows) {
      const key = row[keyColumn]
      if (key == null || key === '') continue
      const value = numericValue(row[valueColumn])
      if (value == null) continue
      valueByKey.set(String(key), value)
    }
  }

  const joined = geojson.features.map((feature) => {
    const featureKey = targetField ? feature.properties?.[targetField] : undefined
    const value = featureKey != null ? valueByKey.get(String(featureKey)) : undefined
    return { feature, featureKey, value }
  })

  const { min, max } = domain(joined.map((entry) => entry.value).filter((value): value is number => value != null))
  const scale = colors.makeScale(min, max)

  let matchedCount = 0
  const features: Feature[] = joined.map(({ feature, featureKey, value }) => {
    const matched = value != null
    if (matched) matchedCount += 1
    return {
      ...feature,
      properties: {
        ...feature.properties,
        __key: featureKey == null ? null : String(featureKey),
        __value: matched ? value : null,
        fillColor: matched ? scale(value as number) : colors.noValue,
      },
    }
  })

  return {
    featureCollection: { type: 'FeatureCollection', features },
    min,
    max,
    matchedCount,
    skippedCount: 0,
  }
}
