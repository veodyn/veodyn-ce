import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MockVisualization, QueryResultData } from '@/lib/mock-data'
import { registerVisualization, registeredVisualizations } from '@veodyn/viz'
import { authoringFor } from '@veodyn/viz/lib/visualizations'
import { HELLO_PANEL_TYPE, helloPanelPlugin } from './hello-panel'

registerVisualization(helloPanelPlugin)

function viz(): MockVisualization {
  return {
    id: 1,
    type: HELLO_PANEL_TYPE,
    name: 'Hello',
    description: '',
    options: {},
    created_at: '',
    updated_at: '',
  }
}

const NO_ROWS: QueryResultData = { columns: [], rows: [] }

describe('helloPanelPlugin', () => {
  it('registers with origin plugin, not core', () => {
    const entry = registeredVisualizations().find((e) => e.plugin.type === HELLO_PANEL_TYPE)
    expect(entry?.origin).toBe('plugin')
  })

  it('declares that it has no authorable options', () => {
    expect(authoringFor(HELLO_PANEL_TYPE)).toEqual({})
  })

  it('renders its panel', () => {
    const Renderer = helloPanelPlugin.Renderer
    render(<Renderer visualization={viz()} data={NO_ROWS} />)
    expect(screen.getByText('Hello Panel')).toBeInTheDocument()
  })
})
