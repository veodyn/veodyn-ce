import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import { getVisualization, registeredTypes } from './index'
import { isRenderableComponent } from '@/test/component-shape'

const data: QueryResultData = {
  columns: [
    { name: 'measured_at', friendly_name: 'Measured At', type: 'datetime' },
    { name: 'on_time_pct', friendly_name: 'On Time (%)', type: 'float' },
  ],
  rows: [{ measured_at: '2026-03-05T06:00:00Z', on_time_pct: 91.4 }],
}

const shuffled: QueryResultData = {
  columns: data.columns,
  rows: [
    { measured_at: '2026-03-07T06:00:00Z', on_time_pct: 92.3 },
    { measured_at: '2026-03-05T06:00:00Z', on_time_pct: 91.4 },
    { measured_at: '2026-03-06T06:00:00Z', on_time_pct: 85.2 },
  ],
}

const CONFIGURED = {
  timeColumn: 'measured_at',
  valueColumn: 'on_time_pct',
  unit: '%',
  target: { value: 90, direction: 'higher-is-better' },
  thresholds: { atRisk: 88, breached: 82 },
}

function validate(options: Record<string, unknown>, result: QueryResultData = data): string[] {
  const plugin = getVisualization('KPI_HISTORY')
  if (!plugin?.validate) return ['KPI_HISTORY has no validate hook']
  return plugin.validate(options, result)
}

describe('the KPI history visualization', () => {
  it('is registered with everything a creatable type needs', () => {
    const plugin = getVisualization('KPI_HISTORY')

    expect(registeredTypes()).toContain('KPI_HISTORY')
    expect(isRenderableComponent(plugin?.Renderer)).toBe(true)
    expect(plugin?.choices?.map((choice) => choice.id)).toEqual(['kpi-history'])
    expect(Object.keys(plugin?.publicOptions ?? {})).toContain('target')
  })

  it('says nothing about a fully configured visualization', () => {
    expect(validate(CONFIGURED)).toEqual([])
  })

  it('names a value column the query stopped returning', () => {
    expect(validate({ ...CONFIGURED, valueColumn: 'on_time_ratio' })).toEqual([
      'The value column "on_time_ratio" is not in this query result.',
    ])
  })

  it('names a time column the query stopped returning', () => {
    expect(validate({ ...CONFIGURED, timeColumn: 'recorded_at' })).toEqual([
      'The time column "recorded_at" is not in this query result.',
    ])
  })

  it('reports thresholds set without a target', () => {
    expect(validate({ ...CONFIGURED, target: undefined })).toEqual([
      'Thresholds are set but no target is, so there is no scale to place a status band on. Set a target as well.',
    ])
  })

  it('reports a target set without thresholds', () => {
    expect(validate({ ...CONFIGURED, thresholds: undefined })).toEqual([
      'A target is set but no thresholds are, so the axis is scaled to the readings alone and the target line can fall outside it. Set At Risk and Breached as well.',
    ])
  })

  it('says nothing about a visualization with neither', () => {
    expect(validate({ timeColumn: 'measured_at', valueColumn: 'on_time_pct' })).toEqual([])
  })

  it('says nothing about a widget created from the builder tile, which has no options at all', () => {
    expect(validate({})).toEqual([])
  })
})

describe('a target the renderer cannot draw', () => {
  it('reports a target whose value was cleared but whose direction remains', () => {
    expect(validate({ ...CONFIGURED, target: { direction: 'higher-is-better' } })).toEqual([
      'The target has a direction but no value, so neither the target line nor the status bands are drawn. Enter a target value.',
    ])
  })

  it('reports a target value that is not a number at all', () => {
    expect(validate({ ...CONFIGURED, target: { value: 'ninety' } })).toEqual([
      'The target has a direction but no value, so neither the target line nor the status bands are drawn. Enter a target value.',
    ])
  })

  it('treats an empty target object as no target rather than as a broken one', () => {
    expect(validate({ timeColumn: 'measured_at', target: {}, thresholds: {} })).toEqual([])
  })
})

describe('thresholds the renderer cannot draw', () => {
  it('reports half a threshold pair', () => {
    expect(validate({ ...CONFIGURED, thresholds: { atRisk: 88 } })).toEqual([
      'A status band needs both At Risk and Breached as numbers. Set both, or clear both.',
    ])
  })

  it('reports thresholds inverted for higher-is-better', () => {
    expect(
      validate({ ...CONFIGURED, thresholds: { atRisk: 70, breached: 90 } })
    ).toEqual(['For higher is better, the at risk threshold must be above the breached threshold.'])
  })

  it('reports thresholds inverted for lower-is-better', () => {
    expect(
      validate({
        ...CONFIGURED,
        target: { value: 4, direction: 'lower-is-better' },
        thresholds: { atRisk: 90, breached: 70 },
      })
    ).toEqual(['For lower is better, the at risk threshold must be below the breached threshold.'])
  })

  it('reports thresholds that are equal', () => {
    expect(validate({ ...CONFIGURED, thresholds: { atRisk: 85, breached: 85 } })).toEqual([
      'For higher is better, the at risk threshold must be above the breached threshold.',
    ])
  })
})

describe('rows that are not in time order', () => {
  it('reports a result whose rows run backwards through time', () => {
    expect(validate(CONFIGURED, shuffled)).toEqual([
      'The rows are not in ascending time order, so the line is drawn in the order the query returned them rather than left to right in time. Order the query by the time column, ascending.',
    ])
  })

  it('says nothing about rows that are in time order', () => {
    expect(
      validate(CONFIGURED, {
        columns: shuffled.columns,
        rows: [...shuffled.rows].sort((a, b) => String(a.measured_at).localeCompare(String(b.measured_at))),
      })
    ).toEqual([])
  })

  it('says nothing about a time column no parser can read', () => {
    expect(
      validate(CONFIGURED, {
        columns: shuffled.columns,
        rows: [
          { measured_at: 'Week 3', on_time_pct: 92.3 },
          { measured_at: 'Week 1', on_time_pct: 91.4 },
        ],
      })
    ).toEqual([])
  })
})

it('does not throw on an options bag that is nothing like the shape it expects', () => {
  const junk = [
    { target: null, thresholds: null },
    { target: 90, thresholds: 'none' },
    { target: { value: null }, thresholds: [88, 82] },
    { timeColumn: 42, valueColumn: false },
  ]

  for (const options of junk) {
    expect(() => validate(options as Record<string, unknown>)).not.toThrow()
  }
})
