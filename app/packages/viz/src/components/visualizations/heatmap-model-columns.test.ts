import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { buildHeatmapModel, resolveColumns } from './heatmap-model'

const columns: QueryResultData['columns'] = [
  { name: 'weekday', friendly_name: 'weekday', type: 'string' },
  { name: 'period', friendly_name: 'period', type: 'string' },
  { name: 'count', friendly_name: 'count', type: 'integer' },
]

const data: QueryResultData = {
  columns,
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 10 },
    { weekday: 'Tuesday', period: 'Evening', count: 34 },
  ],
}

describe('resolveColumns against a stale mapping', () => {
  it('resolves a mapped column that the result set does not carry to undefined', () => {
    const stale: RedashHeatmapOptions = { columnMapping: { renamed_weekday: 'x', period: 'y', count: 'value' } }
    expect(resolveColumns(stale, data).xCol).toBeUndefined()
  })

  it('does not fall through to the positional fallback for the stale role', () => {
    const stale: RedashHeatmapOptions = { columnMapping: { renamed_weekday: 'x', period: 'y', count: 'value' } }
    const resolved = resolveColumns(stale, data)
    expect(resolved.xCol).not.toBe('weekday')
    expect(resolved.yCol).toBe('period')
    expect(resolved.valueCol).toBe('count')
  })

  it('keeps resolving the unmapped case positionally, which is a different case', () => {
    const resolved = resolveColumns({}, data)
    expect(resolved.xCol).toBe('weekday')
    expect(resolved.yCol).toBe('period')
    expect(resolved.valueCol).toBe('count')
  })
})

describe('buildHeatmapModel against a stale mapping', () => {
  it('returns null when the x mapping names a column the result no longer has', () => {
    const model = buildHeatmapModel(
      { columnMapping: { renamed_weekday: 'x', period: 'y', count: 'value' } },
      data
    )
    expect(model).toBeNull()
  })

  it('returns null when the y mapping names a column the result no longer has', () => {
    const model = buildHeatmapModel(
      { columnMapping: { weekday: 'x', renamed_period: 'y', count: 'value' } },
      data
    )
    expect(model).toBeNull()
  })

  it('returns null when the value mapping names a column the result no longer has', () => {
    const model = buildHeatmapModel(
      { columnMapping: { weekday: 'x', period: 'y', renamed_count: 'value' } },
      data
    )
    expect(model).toBeNull()
  })

  it('still builds when the stale mapping is the value one and the aggregation is count', () => {
    const model = buildHeatmapModel(
      { columnMapping: { weekday: 'x', period: 'y', renamed_count: 'value' }, aggregation: 'count' },
      data
    )
    expect(model).not.toBeNull()
    expect(model?.xCategories).toEqual(['Monday', 'Tuesday'])
  })

  it('never collapses the rows into a single category named undefined', () => {
    const model = buildHeatmapModel(
      { columnMapping: { renamed_weekday: 'x', period: 'y', count: 'value' } },
      data
    )
    expect(model?.xCategories ?? []).not.toContain('undefined')
  })

  it('keeps a category genuinely named undefined as its own category', () => {
    const withLiteralUndefined: QueryResultData = {
      columns,
      rows: [
        { weekday: 'undefined', period: 'Morning', count: 10 },
        { weekday: 'Monday', period: 'Morning', count: 34 },
      ],
    }
    const model = buildHeatmapModel({ columnMapping: { weekday: 'x', period: 'y', count: 'value' } }, withLiteralUndefined)
    expect(model?.xCategories).toEqual(['undefined', 'Monday'])
    expect(model?.cells.size).toBe(2)
    expect(Array.from(model?.cells.values() ?? []).sort((a, b) => a - b)).toEqual([10, 34])
  })
})
