import { describe, expect, it } from 'vitest'
import {
  PLUGIN_API_VERSION,
  getVisualization,
  registerVisualization,
  type VisualizationPlugin,
} from '@veodyn/viz'
import { effectiveAudience, visibleVisualizations } from '@/lib/viz-choices'
import { isRenderableComponent } from '@/test/component-shape'

function fakePlugin(type: string, over: Partial<VisualizationPlugin> = {}): VisualizationPlugin {
  return {
    apiVersion: PLUGIN_API_VERSION,
    type,
    displayName: type,
    icon: () => null,
    defaultOptions: {},
    Renderer: () => null,
    ...over,
  }
}

const BACKDROP = fakePlugin('TEST_BACKDROP', { displayName: 'Backdrop', audience: 'internal' })
const BOARD = fakePlugin('TEST_BOARD', { displayName: 'Board' })

registerVisualization(BACKDROP)
registerVisualization(BOARD)

const offeredTypes = (visibility?: Parameters<typeof visibleVisualizations>[0]) =>
  visibleVisualizations(visibility).map((plugin) => plugin.type)

describe('effectiveAudience', () => {
  it('treats a plugin that declares nothing as an analyst type', () => {
    expect(effectiveAudience(BOARD)).toBe('analyst')
    expect(effectiveAudience(BOARD, {})).toBe('analyst')
  })

  it('takes the plugin at its word when config is silent', () => {
    expect(effectiveAudience(BACKDROP)).toBe('internal')
    expect(effectiveAudience(BACKDROP, {})).toBe('internal')
  })

  it('lets config promote a type the plugin called internal', () => {
    expect(effectiveAudience(BACKDROP, { TEST_BACKDROP: 'analyst' })).toBe('analyst')
  })

  it('lets config demote a type the plugin left open', () => {
    expect(effectiveAudience(BOARD, { TEST_BOARD: 'internal' })).toBe('internal')
  })

  it('ignores an override aimed at some other type', () => {
    expect(effectiveAudience(BOARD, { SOMETHING_ELSE: 'internal' })).toBe('analyst')
  })
})

describe('internal types and the picker', () => {
  it('keeps an internal type out of what an analyst is offered', () => {
    const types = offeredTypes()
    expect(types).toContain('TEST_BOARD')
    expect(types).not.toContain('TEST_BACKDROP')
  })

  it('does not touch the lookup a saved visualization renders through', () => {
    expect(isRenderableComponent(getVisualization('TEST_BACKDROP')?.Renderer)).toBe(true)
    expect(getVisualization('TEST_BACKDROP')?.displayName).toBe('Backdrop')
  })

  it('offers an internal type once config promotes it', () => {
    expect(offeredTypes({ audience: { TEST_BACKDROP: 'analyst' } })).toContain('TEST_BACKDROP')
  })

  it('drops a core type once config demotes it', () => {
    expect(offeredTypes({ audience: { TABLE: 'internal' } })).not.toContain('TABLE')
    expect(isRenderableComponent(getVisualization('TABLE')?.Renderer)).toBe(true)
  })

  it('hides an internal type the allowlist names', () => {
    expect(offeredTypes({ enabled: ['TEST_BACKDROP', 'TEST_BOARD'] })).toEqual(['TEST_BOARD'])
  })

  it('hides a promoted type the allowlist leaves out', () => {
    expect(
      offeredTypes({ enabled: ['TEST_BOARD'], audience: { TEST_BACKDROP: 'analyst' } })
    ).toEqual(['TEST_BOARD'])
  })
})
