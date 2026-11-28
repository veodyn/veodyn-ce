import { describe, expect, it } from 'vitest'
import type { RedashChartOptions } from '../../../services/redash/visualization-options'
import { REDASH_GLOBAL_SERIES_TYPES } from '../../../services/redash/visualization-options'
import { missingMappedColumns } from '../../../lib/visualizations/validate-columns'
import type { MockVisualization, QueryResultData } from '../../../types/viz-data'
import { chartShapeProblems, resolveChartShape } from './chart-shape'
import { resolveChartConfig } from './resolve-config'

const KNOWN_CHART_TYPES: readonly string[] = REDASH_GLOBAL_SERIES_TYPES

const FAITHFUL: Record<string, string> = {
  line: 'line',
  area: 'area',
  pie: 'pie',
  scatter: 'scatter',
  column: 'bar',
  bubble: 'scatter',
  bar: 'bar',
}

const MUST_REPORT = ['heatmap', 'box']

const options = (globalSeriesType: string): RedashChartOptions =>
  ({ globalSeriesType }) as RedashChartOptions

describe('chart shape contract', () => {
  it('pins the committed chart-type list', () => {
    expect(KNOWN_CHART_TYPES).toContain('column')
    expect(KNOWN_CHART_TYPES.length).toBe(9)
    expect(KNOWN_CHART_TYPES).toContain('bar')
    expect(KNOWN_CHART_TYPES).not.toContain('custom')
  })

  it('covers every type this app is authoritative for, so a ninth cannot slip through unnoticed', () => {
    expect([...Object.keys(FAITHFUL), ...MUST_REPORT].sort()).toEqual([...KNOWN_CHART_TYPES].sort())
  })

  it.each(Object.entries(FAITHFUL))('draws %s as %s', (stored, shape) => {
    expect(resolveChartShape(stored)).toBe(shape)
    expect(chartShapeProblems(options(stored))).toEqual([])
  })

  it.each(MUST_REPORT)('says out loud that it cannot draw %s', (stored) => {
    const problems = chartShapeProblems(options(stored))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain(stored)
  })

  it('reports nothing for a bubble whether or not a size column is mapped', () => {
    const sized = {
      globalSeriesType: 'bubble',
      columnMapping: { at: 'x', value: 'y', weight: 'size' },
    } as RedashChartOptions
    const unsized = {
      globalSeriesType: 'bubble',
      columnMapping: { at: 'x', value: 'y' },
    } as RedashChartOptions

    expect(chartShapeProblems(sized)).toEqual([])
    expect(chartShapeProblems(unsized)).toEqual([])
    expect(chartShapeProblems(options('bubble'))).toEqual([])
  })

  it('hands a mapped size column to the renderer instead of dropping it', () => {
    const data: QueryResultData = {
      columns: [
        { name: 'at', friendly_name: 'At', type: 'integer' },
        { name: 'value', friendly_name: 'Value', type: 'integer' },
        { name: 'weight', friendly_name: 'Weight', type: 'integer' },
      ],
      rows: [{ at: 1, value: 10, weight: 3 }],
    }
    const visualization = {
      id: 1,
      type: 'CHART',
      name: 'Bubble',
      description: '',
      options: { globalSeriesType: 'bubble', columnMapping: { at: 'x', value: 'y', weight: 'size' } },
      created_at: '2026-07-21T00:00:00Z',
      updated_at: '2026-07-21T00:00:00Z',
    } as MockVisualization

    expect(resolveChartConfig(visualization, data).sizeCol).toBe('weight')
  })

  it('leaves a stale size column to the shared column validator', () => {
    const data: QueryResultData = {
      columns: [
        { name: 'at', friendly_name: 'At', type: 'integer' },
        { name: 'value', friendly_name: 'Value', type: 'integer' },
      ],
      rows: [{ at: 1, value: 10 }],
    }
    const columnMapping = { at: 'x', value: 'y', old_weight: 'size' }
    const visualization = {
      id: 1,
      type: 'CHART',
      name: 'Bubble',
      description: '',
      options: { globalSeriesType: 'bubble', columnMapping },
      created_at: '2026-07-21T00:00:00Z',
      updated_at: '2026-07-21T00:00:00Z',
    } as MockVisualization

    expect(chartShapeProblems({ globalSeriesType: 'bubble', columnMapping } as RedashChartOptions)).toEqual([])
    expect(missingMappedColumns({ columnMapping }, data)).toEqual([
      'The size column "old_weight" is not in this query result.',
    ])
    expect(resolveChartConfig(visualization, data).sizeCol).toBeUndefined()
  })

  it('leaves an unset or empty type as a line, which is the historical default', () => {
    expect(resolveChartShape(undefined)).toBe('line')
    expect(resolveChartShape('')).toBe('line')
    expect(chartShapeProblems({} as RedashChartOptions)).toEqual([])
    expect(chartShapeProblems(options(''))).toEqual([])
  })

  it('reports a type from neither list instead of silently drawing it', () => {
    expect(resolveChartShape('treemap')).toBe('line')
    expect(chartShapeProblems(options('treemap'))).toHaveLength(1)
  })

  it('keeps this app own bar spelling working alongside the alias', () => {
    expect(resolveChartShape('bar')).toBe('bar')
    expect(chartShapeProblems(options('bar'))).toEqual([])
  })
})
