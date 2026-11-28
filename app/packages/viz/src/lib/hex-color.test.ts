import { describe, expect, it } from 'vitest'
import { normalizeHex } from './hex-color'

describe('normalizeHex', () => {
  it('uppercases and keeps a well-formed 6-digit hex, with or without the #', () => {
    expect(normalizeHex('#485ea7')).toBe('#485EA7')
    expect(normalizeHex('485ea7')).toBe('#485EA7')
  })

  it('expands the 3-digit shorthand to 6 digits, with or without the #', () => {
    expect(normalizeHex('#fff')).toBe('#FFFFFF')
    expect(normalizeHex('fff')).toBe('#FFFFFF')
    expect(normalizeHex('#a3c')).toBe('#AA33CC')
  })

  it('rejects a string that is not a hex color of either length', () => {
    expect(() => normalizeHex('nope')).toThrow(/hex color/)
    expect(() => normalizeHex('#12345')).toThrow(/hex color/)
  })
})
