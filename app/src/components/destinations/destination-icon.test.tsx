import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { DestinationIcon } from '@/components/destinations/destination-icon'

const ICON_TYPES = ['email', 'slack', 'webhook']

function glyphOf(type: string | undefined): string {
  const { container } = render(<DestinationIcon type={type} />)
  const svg = container.querySelector('svg')
  return svg?.getAttribute('class') ?? ''
}

describe('destination icons', () => {
  it('gives every enabled type its own glyph', () => {
    const glyphs = ICON_TYPES.map(glyphOf)

    expect(glyphs.every((g) => g !== '')).toBe(true)
    expect(new Set(glyphs).size).toBe(ICON_TYPES.length)
    expect(glyphs.filter((g) => g.includes('lucide-send'))).toEqual([])
  })

  it('falls back to the paper plane for a type it has never seen', () => {
    expect(glyphOf('carrier_pigeon')).toContain('lucide-send')
    expect(glyphOf(undefined)).toContain('lucide-send')
  })
})
