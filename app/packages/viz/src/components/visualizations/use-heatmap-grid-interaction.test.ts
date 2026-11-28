import { describe, expect, it } from 'vitest'
import { nextRovingIndices } from './use-heatmap-grid-interaction'

describe('nextRovingIndices', () => {
  it('clamps ArrowLeft/ArrowUp at index 0, returning 0, not -1', () => {
    expect(nextRovingIndices('ArrowLeft', 0, 0, 3, 2)).toEqual({ nextXi: 0, nextYi: 0 })
    expect(nextRovingIndices('ArrowUp', 0, 0, 3, 2)).toEqual({ nextXi: 0, nextYi: 0 })
  })

  it('clamps ArrowRight/ArrowDown at the last index, not overshooting past it', () => {
    expect(nextRovingIndices('ArrowRight', 2, 1, 3, 2)).toEqual({ nextXi: 2, nextYi: 1 })
    expect(nextRovingIndices('ArrowDown', 2, 1, 3, 2)).toEqual({ nextXi: 2, nextYi: 1 })
  })

  it('moves by exactly one index per direction away from either edge', () => {
    expect(nextRovingIndices('ArrowRight', 0, 0, 3, 2)).toEqual({ nextXi: 1, nextYi: 0 })
    expect(nextRovingIndices('ArrowLeft', 1, 0, 3, 2)).toEqual({ nextXi: 0, nextYi: 0 })
    expect(nextRovingIndices('ArrowDown', 0, 0, 3, 2)).toEqual({ nextXi: 0, nextYi: 1 })
    expect(nextRovingIndices('ArrowUp', 0, 1, 3, 2)).toEqual({ nextXi: 0, nextYi: 0 })
  })

  it('returns null for a non-arrow key, so the caller does not preventDefault or move focus', () => {
    expect(nextRovingIndices('Enter', 0, 0, 3, 2)).toBeNull()
    expect(nextRovingIndices('Tab', 0, 0, 3, 2)).toBeNull()
  })

  it('returns null for an empty axis instead of naming index -1', () => {
    expect(nextRovingIndices('ArrowRight', 0, 0, 0, 0)).toBeNull()
    expect(nextRovingIndices('ArrowDown', 0, 0, 0, 0)).toBeNull()
    expect(nextRovingIndices('ArrowRight', 0, 0, 0, 2)).toBeNull()
    expect(nextRovingIndices('ArrowDown', 0, 0, 3, 0)).toBeNull()
  })
})
