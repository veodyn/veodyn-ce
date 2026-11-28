import { afterEach, describe, expect, it, vi } from 'vitest'
import { getVisualization, listVisualizations } from '@veodyn/viz'
import { isRenderableComponent } from '@/test/component-shape'
import {
  DEFAULT_VIZ_ID,
  allVizChoices,
  adhocVizFor,
  resolveVizChoice,
  visibleVisualizations,
  visibleVizChoices,
} from '@/lib/viz-choices'

describe('viz choices', () => {
  it('resolves every choice to a real visualization type', () => {
    const types = new Set(listVisualizations().map((plugin) => plugin.type))
    for (const choice of allVizChoices()) {
      expect(types, `${choice.id} names an unknown type`).toContain(choice.type)
    }
  })

  it('offers the eleven types with the chart shapes broken out', () => {
    expect(allVizChoices()).toHaveLength(15)
    const shapes = allVizChoices().filter((choice) => choice.type === 'CHART')
    expect(shapes.map((choice) => choice.options.globalSeriesType)).toEqual([
      'line',
      'bar',
      'area',
      'pie',
      'scatter',
    ])
  })

  it('gives every choice a distinct id and label', () => {
    expect(new Set(allVizChoices().map((choice) => choice.id)).size).toBe(allVizChoices().length)
    expect(new Set(allVizChoices().map((choice) => choice.label)).size).toBe(allVizChoices().length)
  })

  it('carries the chart shape as an option rather than as a type', () => {
    expect(adhocVizFor('chart-bar')).toEqual({
      type: 'CHART',
      name: 'Bar',
      options: { globalSeriesType: 'bar' },
    })
  })

  it('starts on the table, which needs no options', () => {
    expect(resolveVizChoice(DEFAULT_VIZ_ID).type).toBe('TABLE')
    expect(adhocVizFor(DEFAULT_VIZ_ID)).toEqual({ type: 'TABLE', name: 'Table', options: {} })
  })

  it('answers an unknown id with the table rather than throwing', () => {
    expect(resolveVizChoice('no-such-choice').id).toBe(DEFAULT_VIZ_ID)
  })
})

describe('the instance allowlist', () => {
  afterEach(() => vi.restoreAllMocks())

  it('offers everything when no allowlist is configured', () => {
    expect(visibleVizChoices(null)).toEqual(allVizChoices())
    expect(visibleVizChoices(undefined)).toEqual(allVizChoices())
    expect(visibleVizChoices({})).toEqual(allVizChoices())
    expect(visibleVisualizations(null)).toEqual(listVisualizations())
  })

  it('keeps only the types the allowlist names', () => {
    expect(visibleVisualizations({ enabled: ['TABLE', 'MAP'] }).map((plugin) => plugin.type)).toEqual([
      'TABLE',
      'MAP',
    ])
  })

  it('filters the builder tiles by the type behind them', () => {
    expect(visibleVizChoices({ enabled: ['TABLE', 'CHART'] }).map((choice) => choice.id)).toEqual([
      'table',
      'chart-line',
      'chart-bar',
      'chart-area',
      'chart-pie',
      'chart-scatter',
    ])
    expect(visibleVizChoices({ enabled: ['TABLE'] }).map((choice) => choice.id)).toEqual(['table'])
  })

  it('treats an empty allowlist as nothing offered, not everything', () => {
    expect(visibleVizChoices({ enabled: [] })).toEqual([])
    expect(visibleVisualizations({ enabled: [] })).toEqual([])
  })

  it('warns once for a name no plugin registers, and ignores it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(
      visibleVizChoices({ enabled: ['TABLE', 'NOT_IN_THIS_BUILD'] }).map((c) => c.id)
    ).toEqual(['table'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('NOT_IN_THIS_BUILD')

    visibleVizChoices({ enabled: ['TABLE', 'NOT_IN_THIS_BUILD'] })
    visibleVisualizations({ enabled: ['NOT_IN_THIS_BUILD'] })
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('says nothing about a name it does recognize', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    visibleVisualizations({ enabled: ['TABLE', 'CHART'] })
    expect(warn).not.toHaveBeenCalled()
  })

  it('does not touch the lookup a saved visualization renders through', () => {
    expect(visibleVisualizations({ enabled: ['CHART'] }).map((plugin) => plugin.type)).toEqual([
      'CHART',
    ])
    expect(isRenderableComponent(getVisualization('MAP')?.Renderer)).toBe(true)
    expect(resolveVizChoice('map').type).toBe('MAP')
  })
})
