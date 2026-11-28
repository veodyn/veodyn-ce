import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  PLUGIN_API_VERSION,
  registerVisualization,
  type VisualizationPlugin,
} from '@veodyn/viz'
import { VisualizationTypeLabel } from './visualization-type-label'

registerVisualization({
  apiVersion: PLUGIN_API_VERSION,
  type: 'TEST_TICKER',
  displayName: 'Ticker',
  icon: () => null,
  defaultOptions: {},
  Renderer: () => null,
} satisfies VisualizationPlugin)

describe('VisualizationTypeLabel', () => {
  it('names a plugin type as one', () => {
    render(<VisualizationTypeLabel type="TEST_TICKER" />)
    expect(screen.getByText('Plugin[Ticker]')).toBeInTheDocument()
  })

  it('leaves a core type named plainly', () => {
    render(<VisualizationTypeLabel type="TABLE" />)
    expect(screen.getByText('Table')).toBeInTheDocument()
    expect(screen.queryByText(/Plugin\[/)).not.toBeInTheDocument()
  })

  it('falls back to the type name for something nothing registered', () => {
    render(<VisualizationTypeLabel type="NOT_REGISTERED" />)
    expect(screen.getByText('NOT_REGISTERED')).toBeInTheDocument()
  })

  it('hides the plug icon from screen readers', () => {
    const { container } = render(<VisualizationTypeLabel type="TEST_TICKER" />)
    const icon = container.querySelector('svg')
    expect(icon).not.toBeNull()
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
  })

  it('gives a core type no icon at all', () => {
    const { container } = render(<VisualizationTypeLabel type="TABLE" />)
    expect(container.querySelector('svg')).toBeNull()
  })
})
