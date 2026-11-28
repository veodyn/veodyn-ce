import { isValidElement, type ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ResolvedChartConfig } from './resolve-config'
import { TimeAxisTick, X_TIME_KEY, planXAxis } from './x-axis-config'

function configFor(overrides: Partial<ResolvedChartConfig> = {}): ResolvedChartConfig {
  return {
    chartType: 'line',
    xCol: 'ts',
    yRightCols: [],
    effectiveYCols: ['value'],
    indexed: false,
    stacking: 'disabled',
    xIsDatetime: true,
    xHasTime: true,
    swappedAxes: false,
    reverseX: false,
    showDataLabels: false,
    donut: false,
    seriesOptions: {},
    yAxis: [],
    referenceLines: [],
    ...overrides,
  }
}

const PATTERNS = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' }

const rows = [
  { ts: '2026-07-22 15:22:25.919', value: 4 },
  { ts: '2026-07-22 15:38:25.919', value: 6 },
  { ts: '2026-07-22 16:04:25.919', value: 2 },
]

describe('planXAxis', () => {
  it('puts a date column on a time scale keyed off a numeric mirror column', () => {
    const plan = planXAxis(configFor(), rows, PATTERNS)

    expect(plan.props.dataKey).toBe(X_TIME_KEY)
    expect(plan.props.type).toBe('number')
    expect(plan.props.scale).toBe('time')
    expect(plan.props.domain).toEqual(['dataMin', 'dataMax'])
  })

  it('hands the planned ticks to the tick renderer', () => {
    const plan = planXAxis(configFor(), rows, PATTERNS)
    const tick = plan.props.tick as ReactElement<{ ticks?: number[] }>

    expect(isValidElement(tick)).toBe(true)
    expect(tick.props.ticks).toEqual(plan.props.ticks)
  })

  it('mirrors each row onto an epoch without disturbing the original value', () => {
    const plan = planXAxis(configFor(), rows, PATTERNS)

    expect(plan.data[0][X_TIME_KEY]).toBe(Date.parse('2026-07-22T15:22:25.919Z'))
    expect(plan.data[0].ts).toBe('2026-07-22 15:22:25.919')
    expect(rows[0]).not.toHaveProperty(X_TIME_KEY)
  })

  it('places ticks on round boundaries instead of on the first row s timestamp', () => {
    const plan = planXAxis(configFor(), rows, PATTERNS)
    const labels = (plan.props.ticks as number[]).map((t) => new Date(t).toISOString())

    expect(labels.length).toBeGreaterThan(1)
    expect(labels.every((iso) => iso.endsWith(':00.000Z'))).toBe(true)
  })

  it('maps an annotation timestamp into the axis coordinate space', () => {
    const plan = planXAxis(configFor(), rows, PATTERNS)

    expect(plan.toAxisValue('2026-07-22 15:38:25.919')).toBe(Date.parse('2026-07-22T15:38:25.919Z'))
    expect(plan.toAxisValue('not a date')).toBeUndefined()
  })

  it('stays categorical when a value in the column will not parse', () => {
    const plan = planXAxis(configFor(), [...rows, { ts: 'unknown', value: 1 }], PATTERNS)

    expect(plan.props.dataKey).toBe('ts')
    expect(plan.props.type).toBeUndefined()
    expect(plan.data[0]).not.toHaveProperty(X_TIME_KEY)
  })

  it('leaves a non-date column alone', () => {
    const plan = planXAxis(configFor({ xIsDatetime: false, xCol: 'name' }), [{ name: 'a', value: 1 }], PATTERNS)

    expect(plan.props.dataKey).toBe('name')
    expect(plan.props.tickFormatter).toBeUndefined()
    expect(plan.props.interval).toBe('preserveStartEnd')
  })

  it('keeps bars on category bands but shortens their tick labels', () => {
    const plan = planXAxis(configFor({ chartType: 'bar' }), rows, PATTERNS, { categorical: true })
    const format = plan.props.tickFormatter as (value: unknown) => string

    expect(plan.props.dataKey).toBe('ts')
    expect(plan.props.type).toBeUndefined()
    expect(format('2026-07-22 15:22:25.919')).toBe('15:22')
  })

  it('measures a tick at the width the configured format actually draws', () => {
    const plan = planXAxis(configFor(), rows, { dateFormat: 'MM/DD/YY', timeFormat: 'hh:mm A' })
    const format = plan.props.tickFormatter as (value: unknown) => string

    expect(format('2026-07-22 15:22:25.919')).toBe('03:22 PM')
  })

  it('labels daily data by date, not by the midnight it happens to fall on', () => {
    const daily = [
      { ts: '2026-03-17', value: 1 },
      { ts: '2026-03-18', value: 2 },
      { ts: '2026-03-19', value: 3 },
    ]
    const plan = planXAxis(configFor({ xHasTime: false }), daily, PATTERNS, { categorical: true })
    const format = plan.props.tickFormatter as (value: unknown) => string

    expect(format('2026-03-18')).toBe('03-18')
  })

  it('handles an empty result without inventing an axis', () => {
    const plan = planXAxis(configFor(), [], PATTERNS)

    expect(plan.props.dataKey).toBe('ts')
    expect(plan.data).toEqual([])
  })
})

describe('TimeAxisTick', () => {
  const midnight = Date.parse('2026-07-23T00:00:00Z')
  const midMorning = Date.parse('2026-07-23T06:00:00Z')

  function renderTick(
    value: number,
    index: number,
    ticks?: number[],
    patterns: { dateFormat: string; timeFormat: string } = PATTERNS,
  ) {
    return render(
      <svg>
        <TimeAxisTick
          granularity="minute"
          patterns={patterns}
          ticks={ticks}
          x={100}
          y={0}
          index={index}
          payload={{ value }}
        />
      </svg>,
    )
  }

  it('states the date under the first tick', () => {
    renderTick(midMorning, 0)

    expect(screen.getByText('06:00')).toBeInTheDocument()
    expect(screen.getByText('2026-07-23')).toBeInTheDocument()
  })

  it('repeats the date only where the day changes', () => {
    renderTick(midnight, 4)

    expect(screen.getByText('00:00')).toBeInTheDocument()
    expect(screen.getByText('2026-07-23')).toBeInTheDocument()
  })

  it('leaves the date off every other tick, so labels cannot collide', () => {
    renderTick(midMorning, 4)

    expect(screen.getByText('06:00')).toBeInTheDocument()
    expect(screen.queryByText('2026-07-23')).not.toBeInTheDocument()
  })

  it('drops the first tick date when the very next tick states its own', () => {
    const evening = Date.parse('2026-07-24T21:00:00Z')
    const nextMidnight = Date.parse('2026-07-25T00:00:00Z')

    renderTick(evening, 0, [evening, nextMidnight])

    expect(screen.getByText('21:00')).toBeInTheDocument()
    expect(screen.queryByText('2026-07-24')).not.toBeInTheDocument()
  })

  it('keeps the first tick date when the next tick is an ordinary one', () => {
    const evening = Date.parse('2026-07-24T21:00:00Z')
    const laterSameDay = Date.parse('2026-07-24T22:00:00Z')

    renderTick(evening, 0, [evening, laterSameDay])

    expect(screen.getByText('2026-07-24')).toBeInTheDocument()
  })

  it('still states the date at a day change that is not the first tick', () => {
    const evening = Date.parse('2026-07-24T21:00:00Z')
    const nextMidnight = Date.parse('2026-07-25T00:00:00Z')

    renderTick(nextMidnight, 1, [evening, nextMidnight])

    expect(screen.getByText('2026-07-25')).toBeInTheDocument()
  })

  it('writes both its lines in the configured formats', () => {
    renderTick(Date.parse('2026-07-24T21:00:00Z'), 0, undefined, {
      dateFormat: 'MM/DD/YY',
      timeFormat: 'hh:mm A',
    })

    expect(screen.getByText('09:00 PM')).toBeInTheDocument()
    expect(screen.getByText('07/24/26')).toBeInTheDocument()
  })
})
