import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider } from '@/components/theme/theme-provider'
import { useThemeScope } from '@veodyn/viz/components/theme/theme-scope'
import { THEME_STORAGE_KEY } from '@/lib/theme-preference'

function Probe() {
  return <span>scope: {useThemeScope()}</span>
}

function setSystemPrefersDark(prefersDark: boolean) {
  window.matchMedia = ((query: string) =>
    ({
      media: query,
      matches: prefersDark,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList) as typeof window.matchMedia
}

const realMatchMedia = window.matchMedia

beforeEach(() => {
  window.localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('data-theme')
  setSystemPrefersDark(false)
})

afterEach(() => {
  window.matchMedia = realMatchMedia
  document.documentElement.className = ''
})

describe('ThemeProvider', () => {
  it('follows the reader on a light OS', () => {
    const { container } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    )
    expect(screen.getByText('scope: light')).toBeInTheDocument()
    expect(container.querySelector('[data-theme="light"]')).not.toBeNull()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('follows the reader onto a dark OS with no configuration at all', () => {
    setSystemPrefersDark(true)
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    )
    expect(screen.getByText('scope: dark')).toBeInTheDocument()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('follows a stored preference over the OS', () => {
    setSystemPrefersDark(true)
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light')
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    )
    expect(screen.getByText('scope: light')).toBeInTheDocument()
  })

  it('puts the dark class on the document element, not only on its wrapper', () => {
    const { container } = render(
      <ThemeProvider force="dark">
        <Probe />
      </ThemeProvider>
    )
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(container.querySelector('.dark')).toBeNull()
  })

  it('lets a surface force its own theme regardless of the preference', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    render(
      <ThemeProvider force="light">
        <Probe />
      </ThemeProvider>
    )
    expect(screen.getByText('scope: light')).toBeInTheDocument()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('publishes the same scope it applies', () => {
    setSystemPrefersDark(true)
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    )
    expect(screen.getByText('scope: dark')).toBeInTheDocument()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
})
