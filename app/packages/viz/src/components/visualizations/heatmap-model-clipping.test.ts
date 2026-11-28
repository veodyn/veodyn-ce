import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { cellKey } from './heatmap-cell-key'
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

const multiRowData: QueryResultData = {
  columns,
  rows: [
    { weekday: 'Monday', period: 'Morning', count: 10 },
    { weekday: 'Monday', period: 'Morning', count: 30 },
    { weekday: 'Monday', period: 'Morning', count: 20 },
  ],
}

describe('buildHeatmapModel clipping', () => {
  describe('clipping left off', () => {
    it('leaves min/max equal to rawMin/rawMax and clipped false when clipOutliers is not set', () => {
      const model = buildHeatmapModel({ columnMapping: mapping }, multiRowData)
      expect(model?.min).toBe(model?.rawMin)
      expect(model?.max).toBe(model?.rawMax)
      expect(model?.clipped).toBe(false)
    })
  })

  describe('outlier clipping', () => {
    const outlierColumns: QueryResultData['columns'] = [
      { name: 'row', friendly_name: 'row', type: 'string' },
      { name: 'col', friendly_name: 'col', type: 'string' },
      { name: 'value', friendly_name: 'value', type: 'integer' },
    ]
    const outlierMapping: RedashHeatmapOptions['columnMapping'] = { row: 'x', col: 'y', value: 'value' }

    const ordinaryRows = Array.from({ length: 100 }, (_, i) => ({
      row: `Row ${i}`,
      col: 'Only',
      value: i + 1,
    }))
    const outlierData: QueryResultData = {
      columns: outlierColumns,
      rows: [...ordinaryRows, { row: 'Outlier', col: 'Only', value: 1_000_000 }],
    }

    it('leaves the raw domain untouched: rawMin/rawMax still see the true outlier', () => {
      const model = buildHeatmapModel({ columnMapping: outlierMapping, clipOutliers: true }, outlierData)
      expect(model?.rawMin).toBe(1)
      expect(model?.rawMax).toBe(1_000_000)
    })

    it('narrows min/max to the 2nd/98th percentile when clipOutliers is set, so the clipped domain DIFFERS from the raw one', () => {
      const model = buildHeatmapModel({ columnMapping: outlierMapping, clipOutliers: true }, outlierData)
      expect(model?.min).toBe(3)
      expect(model?.max).toBe(99)
      expect(model?.min).not.toBe(model?.rawMin)
      expect(model?.max).not.toBe(model?.rawMax)
      expect(model?.clipped).toBe(true)
    })

    it('keeps the outlier cell in the cell map at its true value: clipping narrows the colour domain, it never removes or rewrites data', () => {
      const model = buildHeatmapModel({ columnMapping: outlierMapping, clipOutliers: true }, outlierData)
      expect(model?.cells.get(cellKey('Outlier', 'Only'))).toBe(1_000_000)
      expect(model?.cells.size).toBe(101)
    })
  })

  describe('outlier clipping with a fractional percentile rank', () => {
    const outlierColumns: QueryResultData['columns'] = [
      { name: 'row', friendly_name: 'row', type: 'string' },
      { name: 'col', friendly_name: 'col', type: 'string' },
      { name: 'value', friendly_name: 'value', type: 'integer' },
    ]
    const outlierMapping: RedashHeatmapOptions['columnMapping'] = { row: 'x', col: 'y', value: 'value' }
    const fractionalRankRows = Array.from({ length: 10 }, (_, i) => ({
      row: `Row ${i}`,
      col: 'Only',
      value: (i + 1) * 10,
    }))
    const fractionalRankData: QueryResultData = { columns: outlierColumns, rows: fractionalRankRows }

    it('interpolates between the two bracketing values at a fractional rank, rather than snapping to either one', () => {
      const model = buildHeatmapModel({ columnMapping: outlierMapping, clipOutliers: true }, fractionalRankData)
      expect(model?.min).toBeCloseTo(11.8, 5)
      expect(model?.max).toBeCloseTo(98.2, 5)
      expect(model?.clipped).toBe(true)
    })
  })
})
