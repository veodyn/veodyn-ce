import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import type { RedashHeatmapOptions } from '../../services/redash/visualization-options'
import { cellKey } from './heatmap-cell-key'
import { buildHeatmapModel } from './heatmap-model'
import { sortYCategories } from './heatmap-model-sort'

const columns: QueryResultData['columns'] = [
  { name: 'quarter', friendly_name: 'Quarter', type: 'string' },
  { name: 'team', friendly_name: 'Team', type: 'string' },
  { name: 'deals', friendly_name: 'Deals', type: 'integer' },
]

const mapping: RedashHeatmapOptions['columnMapping'] = {
  quarter: 'x',
  team: 'y',
  deals: 'value',
}

const rows: QueryResultData['rows'] = []
for (const [quarter, values] of [
  ['Q1', { Steady: 10, Spike: 30, Middle: 12 }],
  ['Q2', { Steady: 10, Spike: 1, Middle: 12 }],
  ['Q3', { Steady: 10, Spike: 1, Middle: 12 }],
  ['Q4', { Steady: 10, Spike: 1, Middle: 1 }],
] as const) {
  for (const [team, deals] of Object.entries(values)) {
    rows.push({ quarter, team, deals })
  }
}

const data: QueryResultData = { columns, rows }

const order = (sortRows?: RedashHeatmapOptions['sortRows']) =>
  buildHeatmapModel({ columnMapping: mapping, sortRows }, data)?.yCategories

describe('buildHeatmapModel sortRows', () => {
  it('keeps the order the rows first appear in when sortRows is none', () => {
    expect(order('none')).toEqual(['Steady', 'Spike', 'Middle'])
  })

  it('defaults to that same order when sortRows is absent, so no saved heatmap changes shape', () => {
    expect(order(undefined)).toEqual(['Steady', 'Spike', 'Middle'])
  })

  it('ranks rows by the sum of their cells, descending, with sortRows total', () => {
    expect(order('total')).toEqual(['Steady', 'Middle', 'Spike'])
  })

  it('ranks rows by their single largest cell, descending, with sortRows peak', () => {
    expect(order('peak')).toEqual(['Spike', 'Middle', 'Steady'])
  })

  it('produces three genuinely different orders, so each mode above is discriminated', () => {
    const none = order('none')
    const total = order('total')
    const peak = order('peak')
    expect(total).not.toEqual(none)
    expect(peak).not.toEqual(none)
    expect(peak).not.toEqual(total)
  })

  it('leaves the columns and every cell value untouched: sortRows reorders rows and nothing else', () => {
    const unsorted = buildHeatmapModel({ columnMapping: mapping }, data)
    const sorted = buildHeatmapModel({ columnMapping: mapping, sortRows: 'peak' }, data)

    expect(sorted?.xCategories).toEqual(unsorted?.xCategories)
    expect(sorted?.xCategories).toEqual(['Q1', 'Q2', 'Q3', 'Q4'])
    expect(Object.fromEntries(sorted?.cells ?? [])).toEqual(Object.fromEntries(unsorted?.cells ?? []))
    expect(sorted?.min).toBe(unsorted?.min)
    expect(sorted?.max).toBe(unsorted?.max)
  })

  it('keeps tied rows in the order they first appeared, rather than sorting them by name', () => {
    const tied: QueryResultData = {
      columns,
      rows: [
        { quarter: 'Q1', team: 'Zulu', deals: 7 },
        { quarter: 'Q1', team: 'Mike', deals: 7 },
        { quarter: 'Q1', team: 'Alfa', deals: 7 },
        { quarter: 'Q2', team: 'Zulu', deals: 7 },
        { quarter: 'Q2', team: 'Mike', deals: 7 },
        { quarter: 'Q2', team: 'Alfa', deals: 7 },
      ],
    }
    const none = buildHeatmapModel({ columnMapping: mapping }, tied)?.yCategories
    expect(none).toEqual(['Zulu', 'Mike', 'Alfa'])
    expect(buildHeatmapModel({ columnMapping: mapping, sortRows: 'total' }, tied)?.yCategories).toEqual(none)
    expect(buildHeatmapModel({ columnMapping: mapping, sortRows: 'peak' }, tied)?.yCategories).toEqual(none)
  })

  it('sinks a row with no cells at all to the bottom, even against a grid of negative values', () => {
    const cells = new Map([
      [cellKey('Q1', 'Real'), -5],
      [cellKey('Q2', 'Real'), -9],
    ])
    expect(sortYCategories(['Empty', 'Real'], ['Q1', 'Q2'], cells, 'total')).toEqual(['Real', 'Empty'])
    expect(sortYCategories(['Empty', 'Real'], ['Q1', 'Q2'], cells, 'peak')).toEqual(['Real', 'Empty'])
  })

  it('treats an (x, y) combination with no rows as absent, not as a zero', () => {
    const negative: QueryResultData = {
      columns,
      rows: [
        { quarter: 'Q1', team: 'Sparse', deals: -5 },
        { quarter: 'Q1', team: 'Dense', deals: -1 },
        { quarter: 'Q2', team: 'Sparse', deals: -5 },
        { quarter: 'Q2', team: 'Dense', deals: -1 },
        { quarter: 'Q3', team: 'Dense', deals: -1 },
        { quarter: 'Q4', team: 'Dense', deals: -1 },
      ],
    }
    const model = buildHeatmapModel({ columnMapping: mapping, sortRows: 'peak' }, negative)
    expect(model?.cells.has(cellKey('Q3', 'Sparse'))).toBe(false)
    expect(model?.cells.has(cellKey('Q4', 'Sparse'))).toBe(false)

    expect(model?.yCategories).toEqual(['Dense', 'Sparse'])
  })
})
