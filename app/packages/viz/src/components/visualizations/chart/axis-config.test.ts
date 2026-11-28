import { describe, expect, it } from 'vitest'
import type { ResolvedChartConfig } from './resolve-config'
import {
  AXIS_LINE,
  AXIS_TICK,
  BASELINE_VALUE_DOMAIN,
  GRID,
  headroomDomain,
  INDEXED_AXIS_LABEL_TEXT,
  indexedYAxisLabel,
  referenceLinesFor,
  Y_AXIS_HEADROOM,
  yAxisPropsFor,
} from './axis-config'

function configWithYAxis(
  yAxis: ResolvedChartConfig['yAxis'],
): ResolvedChartConfig {
  return {
    chartType: 'line',
    xCol: 'date',
    yRightCols: [],
    effectiveYCols: ['value'],
    indexed: false,
    stacking: 'disabled',
    xIsDatetime: true,
    xHasTime: false,
    swappedAxes: false,
    reverseX: false,
    showDataLabels: false,
    donut: false,
    seriesOptions: {},
    yAxis,
    referenceLines: [],
  }
}

function peakHeight(dataDomain: [number, number]): number {
  const [floor, ceiling] = headroomDomain(dataDomain, 'linear')
  return (dataDomain[1] - floor) / (ceiling - floor)
}

describe('headroomDomain', () => {
  it('leaves the highest mark a fifth of the plot short of the ceiling', () => {
    expect(peakHeight([0, 100])).toBeCloseTo(1 / (1 + Y_AXIS_HEADROOM), 6)
  })

  it('leaves the same share of the plot free whatever the magnitudes are', () => {
    for (const dataDomain of [[4_800, 22_300], [88.1, 91.9], [0.2, 3.4], [-100, -20], [-50, 50]] as [number, number][]) {
      expect(peakHeight(dataDomain)).toBeCloseTo(1 / (1 + Y_AXIS_HEADROOM), 6)
    }
  })

  it('keeps the floor recharts would have drawn, rather than starting at the lowest value', () => {
    const [floor] = headroomDomain([4_800, 22_300], 'linear')

    expect(floor).toBeLessThanOrEqual(4_800)
    expect(floor).toBe(4_500)
  })

  it('pads a log axis in log space, so decades do not swallow the headroom', () => {
    const [, ceiling] = headroomDomain([1, 1_000], 'log')

    expect(ceiling).toBeCloseTo(1_000 * 1_000 ** Y_AXIS_HEADROOM, 6)
  })

  it('leaves a log domain that touches zero alone, since it has no log span', () => {
    expect(headroomDomain([0, 100], 'log')).toEqual([0, 100])
  })

  it('does not collapse a flat series onto a single point', () => {
    const [floor, ceiling] = headroomDomain([50, 50], 'linear')

    expect(ceiling).toBeGreaterThan(50)
    expect(floor).toBeLessThan(50)
  })

  it('leaves a flat zero series to recharts rather than returning no scale at all', () => {
    expect(headroomDomain([0, 0], 'linear')).toEqual([0, 0])
  })

  it('passes a non-finite domain straight back, so recharts falls back to the data', () => {
    expect(headroomDomain([Infinity, -Infinity], 'linear')).toEqual([Infinity, -Infinity])
  })
})

describe('yAxisPropsFor', () => {
  it('maps a logarithmic axis and honours its explicit bounds exactly', () => {
    const config = configWithYAxis([
      { type: 'logarithmic', rangeMin: 1, rangeMax: 1_000 },
    ])
    const props = yAxisPropsFor(0, config)

    expect(props.scale).toBe('log')
    expect(props.domain([5, 500])).toEqual([1, 1_000])
  })

  it('gives an axis with only a floor pinned the headroom above it', () => {
    const config = configWithYAxis([{ rangeMin: 0 }])
    const [floor, ceiling] = yAxisPropsFor(0, config).domain([10, 100])

    expect(floor).toBe(0)
    expect(ceiling).toBeGreaterThanOrEqual(100 * (1 + Y_AXIS_HEADROOM))
  })

  it('defaults a missing axis to a linear headroom domain', () => {
    const config = configWithYAxis([])
    const props = yAxisPropsFor(1, config)

    expect(props.scale).toBe('linear')
    expect(props.domain([0, 100])).toEqual(headroomDomain([0, 100], 'linear'))
  })

  it('asks the axis not to re-round the domain it was given', () => {
    expect(yAxisPropsFor(0, configWithYAxis([])).niceTicks).toBe('none')
  })

  it('hands every render the same domain function when no bound is pinned', () => {
    const config = configWithYAxis([])

    expect(yAxisPropsFor(0, config).domain).toBe(yAxisPropsFor(0, config).domain)
  })

  it('ignores a saved raw rangeMin/rangeMax when the chart is effectively indexed', () => {
    const config: ResolvedChartConfig = {
      ...configWithYAxis([{ rangeMin: 1_000_000, rangeMax: 2_000_000 }]),
      indexed: true,
    }

    expect(yAxisPropsFor(0, config).domain([90, 110])).toEqual(headroomDomain([90, 110], 'linear'))
  })

  it('forces a linear scale when the chart is effectively indexed, even with a saved logarithmic axis', () => {
    const config: ResolvedChartConfig = {
      ...configWithYAxis([{ type: 'logarithmic' }]),
      indexed: true,
    }

    expect(yAxisPropsFor(0, config).scale).toBe('linear')
  })
})

describe('BASELINE_VALUE_DOMAIN', () => {
  const [floor, ceiling] = BASELINE_VALUE_DOMAIN

  it('keeps the zero baseline a bar grows from', () => {
    expect(floor).toBe(0)
  })

  it('leaves the longest bar a fifth of the plot short of the far end', () => {
    expect(ceiling(100)).toBeCloseTo(100 * (1 + Y_AXIS_HEADROOM), 6)
  })

  it('reaches no further than the data when every value is negative', () => {
    expect(ceiling(-100)).toBeLessThanOrEqual(-100)
  })
})

describe('referenceLinesFor', () => {
  it('drops y reference lines but keeps x ones when the chart is effectively indexed', () => {
    const config: ResolvedChartConfig = {
      ...configWithYAxis([]),
      indexed: true,
      referenceLines: [
        { value: 1_500_000, label: 'y threshold' },
        { value: 5, label: 'x threshold', axis: 'x' },
      ],
    }

    expect(referenceLinesFor(config).map((line) => line.label)).toEqual(['x threshold'])
  })

  it('keeps every reference line when the chart is not indexed', () => {
    const config: ResolvedChartConfig = {
      ...configWithYAxis([]),
      indexed: false,
      referenceLines: [
        { value: 1_500_000, label: 'y threshold' },
        { value: 5, label: 'x threshold', axis: 'x' },
      ],
    }

    expect(referenceLinesFor(config).map((line) => line.label)).toEqual(['y threshold', 'x threshold'])
  })
})

describe('chart chrome constants', () => {
  it('paints tick text with a token, not a literal', () => {
    expect(AXIS_TICK.fill).toMatch(/^var\(--[a-z-]+\)$/)
  })

  it('gives ticks tabular figures, since they stack vertically', () => {
    expect(AXIS_TICK.fontVariantNumeric).toBe('tabular-nums')
  })

  it('draws the axis line as the same hairline as the grid', () => {
    expect(AXIS_LINE.stroke).toBe(GRID.stroke)
  })

  it('drops the per-tick spur, since the label already marks the position', () => {
    expect(AXIS_LINE.tickLine).toBe(false)
  })

  it('draws horizontal rules only', () => {
    expect(GRID.vertical).toBe(false)
  })

  it('defines no dash pattern, so the grid does not read as a threshold', () => {
    expect(GRID).not.toHaveProperty('strokeDasharray')
  })
})

describe('indexedYAxisLabel', () => {
  it('names the scale as an index, not a raw magnitude', () => {
    expect(indexedYAxisLabel().value).toBe(INDEXED_AXIS_LABEL_TEXT)
  })

  it('does not claim every series starts at 100, since a negative-starting series is indexed to -100', () => {
    expect(INDEXED_AXIS_LABEL_TEXT).not.toMatch(/every series/i)
    expect(INDEXED_AXIS_LABEL_TEXT).toMatch(/-100/)
  })

  it('paints the label with a token, not a literal', () => {
    expect(indexedYAxisLabel().fill).toMatch(/^var\(--[a-z-]+\)$/)
  })
})
