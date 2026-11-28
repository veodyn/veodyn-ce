import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider } from './theme-provider'
import { useThemeScope } from '@veodyn/viz/components/theme/theme-scope'
import { WidgetThemeBoundary } from '@veodyn/viz/components/theme/widget-theme-boundary'

function ScopeProbe() {
  return <span data-testid="scope">{useThemeScope()}</span>
}

function renderIn(app: 'light' | 'dark', widget: 'auto' | 'light' | 'dark') {
  return render(
    <ThemeProvider force={app}>
      <WidgetThemeBoundary theme={widget}>
        <ScopeProbe />
      </WidgetThemeBoundary>
    </ThemeProvider>
  )
}

function boundaryOf(): HTMLElement {
  const el = screen.getByTestId('scope').closest('[data-theme]')
  if (!el) throw new Error('[widget-theme] no boundary element rendered')
  return el as HTMLElement
}

describe('WidgetThemeBoundary', () => {
  it('follows the app when the widget asks for auto', () => {
    renderIn('dark', 'auto')
    expect(screen.getByTestId('scope').textContent).toBe('dark')
  })

  it('pins dark inside a light app', () => {
    renderIn('light', 'dark')
    expect(screen.getByTestId('scope').textContent).toBe('dark')
    expect(boundaryOf().className).toContain('dark')
  })

  it('pins light inside a dark app', () => {
    renderIn('dark', 'light')
    expect(screen.getByTestId('scope').textContent).toBe('light')
    expect(boundaryOf().style.getPropertyValue('--background')).toBe('#F7F5F0')
  })

  it('moves the token class and the renderer scope together', () => {
    renderIn('light', 'dark')
    const el = boundaryOf()
    expect(el.getAttribute('data-theme')).toBe('dark')
    expect(el.style.getPropertyValue('--background')).toBe('#0B0E14')
    expect(screen.getByTestId('scope').textContent).toBe('dark')
  })

  it('adds no layout box when it is not overriding anything', () => {
    renderIn('light', 'auto')
    const el = boundaryOf()
    expect(el.className).toContain('contents')
    expect(el.style.getPropertyValue('--background')).toBe('')
  })

  it('becomes a real painted box when it does override', () => {
    renderIn('light', 'dark')
    const className = boundaryOf().className
    expect(className).not.toContain('contents')
    expect(className).toContain('bg-background')
  })
})
