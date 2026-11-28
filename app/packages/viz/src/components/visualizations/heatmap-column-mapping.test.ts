import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import { inferHeatmapColumnMapping } from './heatmap-column-mapping'

function result(columns: [string, string][]): QueryResultData {
  return {
    columns: columns.map(([name, type]) => ({ name, friendly_name: name, type })),
    rows: [],
  }
}

describe('inferHeatmapColumnMapping', () => {
  it('colours by the first measure when the query returns more than one', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['hour', 'datetime'],
        ['station', 'string'],
        ['avg_aqi', 'float'],
        ['max_aqi', 'float'],
      ])
    )

    expect(mapping).toEqual({ hour: 'x', station: 'y', avg_aqi: 'value' })
  })

  it('takes the aggregate as the value even when a grouping column is numeric', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['hour', 'integer'],
        ['name', 'string'],
        ['avg_bikes', 'float'],
      ])
    )

    expect(mapping).toEqual({ hour: 'x', name: 'y', avg_bikes: 'value' })
  })

  it('keeps the two grouping columns in the order the query returned them', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['station', 'string'],
        ['day', 'date'],
        ['trips', 'integer'],
      ])
    )

    expect(mapping).toEqual({ station: 'x', day: 'y', trips: 'value' })
  })

  it('ignores the columns past the first two axes rather than mapping them', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['station', 'string'],
        ['day', 'date'],
        ['line', 'string'],
        ['trips', 'integer'],
      ])
    )

    expect(mapping).toEqual({ station: 'x', day: 'y', trips: 'value' })
  })

  it('writes nothing when there is no measure to colour by', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['station', 'string'],
        ['day', 'date'],
      ])
    )

    expect(mapping).toEqual({})
  })

  it('writes nothing rather than half a mapping when an axis is missing', () => {
    const mapping = inferHeatmapColumnMapping(
      result([
        ['station', 'string'],
        ['trips', 'integer'],
      ])
    )

    expect(mapping).toEqual({})
  })

  it('writes nothing for an empty result', () => {
    expect(inferHeatmapColumnMapping(result([]))).toEqual({})
  })
})
