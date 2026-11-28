import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { cellKey } from './heatmap-cell-key'
import { buildHeatmapModel, HEATMAP_VALUE_DENSITY_THRESHOLD, shouldShowValues } from './heatmap-model'

const columns: QueryResultData['columns'] = [
  { name: 'weekday', friendly_name: 'weekday', type: 'string' },
  { name: 'period', friendly_name: 'period', type: 'string' },
  { name: 'count', friendly_name: 'count', type: 'integer' },
]

const mapping: RedashHeatmapOptions['columnMapping'] = {
  weekday: 'x',
  period: 'y',
  count: 'value',
}

const multiRowData: QueryResultData = {
  columns,
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 10 },
    { weekday: 'Monday', period: 'Morning', count: 30 },
    { weekday: 'Monday', period: 'Morning', count: 20 },
  ],
}

describe('buildHeatmapModel', () => {
  describe('aggregations', () => {
    it('sums duplicate cells by default', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(60)
    })

    it('averages duplicate cells with aggregation avg', () => {
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'avg' }, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(20)
    })

    it('takes the minimum of duplicate cells with aggregation min', () => {
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'min' }, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(10)
    })

    it('takes the maximum of duplicate cells with aggregation max', () => {
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'max' }, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(30)
    })

    it('counts rows per cell with aggregation count, ignoring the value column entirely', () => {
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'count' }, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(3)
    })

  })

  describe('duplicate cells collapsing', () => {
    it('collapses multiple rows for the same (x, y) pair into a single cell entry', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, multiRowData)
      expect(model?.cells.size).toBe(1)
    })

    it('keeps distinct (x, y) pairs as separate cells', () => {
      const twoCells: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: 10 },
          { weekday: 'Tuesday', period: 'Evening', count: 34 },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, twoCells)
      expect(model?.cells.size).toBe(2)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(10)
      expect(model?.cells.get(cellKey('Tuesday', 'Evening'))).toBe(34)
    })

    it('keeps two category pairs whose text runs together into the same string as separate cells', () => {
      const collidingPairs: QueryResultData = {
        columns,
        rows: [
          { weekday: 'New York', period: 'West', count: 10 },
          { weekday: 'New', period: 'York West', count: 20 },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, collidingPairs)
      expect(model?.cells.size).toBe(2)
      expect(Array.from(model?.cells.values() ?? []).sort((a, b) => a - b)).toEqual([10, 20])
      expect(Array.from(model?.cells.values() ?? [])).not.toContain(30)
    })
  })

  describe('category order', () => {
    it('preserves first-seen row order for categories, not sorted order', () => {
      const outOfAlphaOrder: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Wednesday', period: 'Evening', count: 1 },
          { weekday: 'Monday', period: 'Morning', count: 2 },
          { weekday: 'Tuesday', period: 'Afternoon', count: 3 },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, outOfAlphaOrder)
      expect(model?.xCategories).toEqual(['Wednesday', 'Monday', 'Tuesday'])
      expect(model?.yCategories).toEqual(['Evening', 'Morning', 'Afternoon'])
    })
  })

  describe('missing columns', () => {
    it('returns null when there is no resolvable y column', () => {
      const oneColumn: QueryResultData = {
        columns: [{ name: 'weekday', friendly_name: 'weekday', type: 'string' }],
        rows: [{ weekday: 'Monday' }],
      }
      const model = buildHeatmapModel({}, oneColumn)
      expect(model).toBeNull()
    })

    it('returns null when there is no resolvable value column and aggregation is not count', () => {
      const noValueColumn: QueryResultData = {
        columns: [
          { name: 'weekday', friendly_name: 'weekday', type: 'string' },
          { name: 'period', friendly_name: 'period', type: 'string' },
        ],
        rows: [{ weekday: 'Monday', period: 'Morning' }],
      }
      const model = buildHeatmapModel({}, noValueColumn)
      expect(model).toBeNull()
    })

    it('does not require a value column when aggregation is count', () => {
      const noValueColumn: QueryResultData = {
        columns: [
          { name: 'weekday', friendly_name: 'weekday', type: 'string' },
          { name: 'period', friendly_name: 'period', type: 'string' },
        ],
        rows: [{ weekday: 'Monday', period: 'Morning' }],
      }
      const model = buildHeatmapModel({ aggregation: 'count' }, noValueColumn)
      expect(model).not.toBeNull()
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(1)
    })
  })

  describe('empty result', () => {
    it('returns an empty model with a zeroed domain instead of Infinity, when there are no rows', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, { columns, rows: [] })
      expect(model).not.toBeNull()
      expect(model?.xCategories).toEqual([])
      expect(model?.yCategories).toEqual([])
      expect(model?.cells.size).toBe(0)
      expect(model?.min).toBe(0)
      expect(model?.max).toBe(0)
      expect(model?.rawMin).toBe(0)
      expect(model?.rawMax).toBe(0)
      expect(model?.cellCount).toBe(0)
    })
  })

  describe('single-cell result', () => {
    it('sets min equal to max when there is exactly one cell', () => {
      const singleCell: QueryResultData = {
        columns,
        rows: [{ weekday: 'Monday', period: 'Morning', count: 42 }],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, singleCell)
      expect(model?.min).toBe(42)
      expect(model?.max).toBe(42)
      expect(model?.rawMin).toBe(42)
      expect(model?.rawMax).toBe(42)
      expect(model?.cellCount).toBe(1)
    })
  })

  describe('column fallback resolution', () => {
    it('falls back to the first two columns for x and y, and the first remaining numeric column for value, when no mapping is given', () => {
      const model = buildHeatmapModel({}, multiRowData)
      expect(model?.cells.get(cellKey('Monday', 'Morning'))).toBe(60)
    })
  })

})

describe('shouldShowValues', () => {
  it('sets the density threshold to exactly 150 cells', () => {
    expect(HEATMAP_VALUE_DENSITY_THRESHOLD).toBe(150)
  })

  describe('the auto boundary, checked at the exact cell counts the brief names', () => {
    it('shows values at exactly 150 cells', () => {
      expect(shouldShowValues('auto', 150)).toBe(true)
    })

    it('hides values at exactly 151 cells', () => {
      expect(shouldShowValues('auto', 151)).toBe(false)
    })

    it('treats the default (no showValues set) the same as auto', () => {
      expect(shouldShowValues(undefined, 150)).toBe(true)
      expect(shouldShowValues(undefined, 151)).toBe(false)
    })
  })

  describe('explicit overrides', () => {
    it('always shows values on a grid far past the threshold', () => {
      expect(shouldShowValues('always', 10_000)).toBe(true)
    })

    it('never shows values on a single-cell grid', () => {
      expect(shouldShowValues('never', 1)).toBe(false)
    })
  })
})
