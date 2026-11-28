import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { buildHeatmapModel } from './heatmap-model'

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

const oneValidOneNull: QueryResultData = {
  columns,
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 10 },
    { weekday: 'Monday', period: 'Morning', count: null },
  ],
}

const oneValidCellOneEmptyCell: QueryResultData = {
  columns,
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 10 },
    { weekday: 'Tuesday', period: 'Evening', count: null },
  ],
}

describe('buildHeatmapModel value validity', () => {
  describe('an invalid observation is skipped, not read as zero', () => {
    it('averages over the valid observations only', () => {
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'avg' }, oneValidOneNull)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([10])
    })

    it('takes min and max over the valid observations only', () => {
      const min = buildHeatmapModel({ columnMapping: mapping, aggregation: 'min' }, oneValidOneNull)
      const max = buildHeatmapModel({ columnMapping: mapping, aggregation: 'max' }, oneValidOneNull)
      expect(Array.from(min?.cells.values() ?? [])).toEqual([10])
      expect(Array.from(max?.cells.values() ?? [])).toEqual([10])
    })

    it('skips undefined, an empty string, a blank string and a non-numeric string alike', () => {
      const assorted: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: 10 },
          { weekday: 'Monday', period: 'Morning', count: undefined },
          { weekday: 'Monday', period: 'Morning', count: '' },
          { weekday: 'Monday', period: 'Morning', count: '   ' },
          { weekday: 'Monday', period: 'Morning', count: 'not-a-number' },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'avg' }, assorted)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([10])
    })

    it('still reads a numeric string as the number it spells', () => {
      const numericStrings: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: '10' },
          { weekday: 'Monday', period: 'Morning', count: '30' },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, numericStrings)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([40])
    })
  })

  describe('a cell with nothing valid in it', () => {
    it('is omitted from the cell map rather than stored as a zero', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, oneValidCellOneEmptyCell)
      expect(model?.cells.size).toBe(1)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([10])
    })

    it('leaves the colour domain to the cells that do have data', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, oneValidCellOneEmptyCell)
      expect(model?.rawMin).toBe(10)
      expect(model?.rawMax).toBe(10)
      expect(model?.min).toBe(10)
      expect(model?.max).toBe(10)
    })

    it('keeps its categories on the axes, so the row and column still exist and read as blank', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, oneValidCellOneEmptyCell)
      expect(model?.xCategories).toEqual(['Monday', 'Tuesday'])
      expect(model?.yCategories).toEqual(['Morning', 'Evening'])
    })
  })

  describe('a genuine zero is a real observation', () => {
    it('counts a zero in the average rather than discarding it', () => {
      const withZero: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: 0 },
          { weekday: 'Monday', period: 'Morning', count: 10 },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'avg' }, withZero)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([5])
    })

    it('keeps a cell whose only observation is zero', () => {
      const onlyZero: QueryResultData = {
        columns,
        rows: [{ weekday: 'Monday', period: 'Morning', count: 0 }],
      }
      const model = buildHeatmapModel({ columnMapping: mapping }, onlyZero)
      expect(model?.cells.size).toBe(1)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([0])
      expect(model?.rawMin).toBe(0)
    })
  })

  describe('count aggregation ignores the value column entirely', () => {
    it('counts every row in the cell, including the ones with no usable value', () => {
      const someInvalid: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: 10 },
          { weekday: 'Monday', period: 'Morning', count: null },
          { weekday: 'Monday', period: 'Morning', count: 'not-a-number' },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'count' }, someInvalid)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([3])
    })

    it('keeps a cell whose every row has an unusable value', () => {
      const allInvalid: QueryResultData = {
        columns,
        rows: [
          { weekday: 'Monday', period: 'Morning', count: null },
          { weekday: 'Monday', period: 'Morning', count: null },
        ],
      }
      const model = buildHeatmapModel({ columnMapping: mapping, aggregation: 'count' }, allInvalid)
      expect(model?.cells.size).toBe(1)
      expect(Array.from(model?.cells.values() ?? [])).toEqual([2])
    })
  })
})
