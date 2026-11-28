import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { THEME_STORAGE_KEY } from '@/lib/theme-preference'
import type { FeatureDescriptor } from '@/features'

let mockPathname = '/queries'
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}))

const mockRegistry: Record<string, FeatureDescriptor> = {
  alpha: {
    id: 'alpha',
    nav: [],
    routes: [{ pattern: /^\/alpha(\/|$)/, bareChrome: true, forcedTheme: 'dark' }],
  },
  beta: {
    id: 'beta',
    nav: [],
    routes: [
      { pattern: /^\/beta\/[^/]+\/paper\/?$/, bareChrome: true, forcedTheme: 'light' },
    ],
  },
}
vi.mock('@/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features')>()
  return {
    ...actual,
    featureRouteFor: (pathname: string) => actual.featureRouteFor(pathname, mockRegistry),
    featureList: () => actual.featureList(mockRegistry),
  }
})
vi.mock('@/components/auth/session-provider', () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="session-provider">{children}</div>
  ),
}))
vi.mock('@/components/layout/app-sidebar', () => ({
  AppSidebar: () => <nav data-testid="app-sidebar" />,
}))
vi.mock('@/components/shared/offline-banner', () => ({
  OfflineBanner: () => null,
}))
vi.mock('@/components/ui/sonner', () => ({
  Toaster: () => null,
}))
vi.mock('@/components/search/command-palette-provider', () => ({
  CommandPaletteProvider: () => null,
}))

import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

describe('AuthenticatedLayout', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('data-theme')
  })

  it('renders the sidebar chrome for an app route', () => {
    mockPathname = '/queries'
    render(
      <AuthenticatedLayout>
        <div>Page body</div>
      </AuthenticatedLayout>
    )
    expect(screen.getByTestId('app-sidebar')).toBeInTheDocument()
    expect(screen.getByText('Page body')).toBeInTheDocument()
  })

  it('bypasses the chrome for embed routes', () => {
    mockPathname = '/embed/public/abc'
    render(
      <AuthenticatedLayout>
        <div>Embed body</div>
      </AuthenticatedLayout>
    )
    expect(screen.queryByTestId('app-sidebar')).not.toBeInTheDocument()
    expect(screen.getByText('Embed body')).toBeInTheDocument()
  })

  it('bypasses the chrome for a public report link', () => {
    mockPathname = '/reports/public/rpt_abc_123'
    render(
      <AuthenticatedLayout>
        <div>Public report body</div>
      </AuthenticatedLayout>
    )
    expect(screen.queryByTestId('app-sidebar')).not.toBeInTheDocument()
    expect(screen.getByText('Public report body')).toBeInTheDocument()
  })

  it('keeps the chrome on the authenticated report routes', () => {
    for (const pathname of ['/reports', '/reports/quarterly-review', '/reports/publications']) {
      mockPathname = pathname
      const { unmount } = render(
        <AuthenticatedLayout>
          <div>Report body</div>
        </AuthenticatedLayout>
      )
      expect(screen.getByTestId('app-sidebar')).toBeInTheDocument()
      unmount()
    }
  })

  it('renders a chrome-free but still authenticated shell for a route that asks for it', () => {
    mockPathname = '/beta/quarterly-review/paper'
    render(
      <AuthenticatedLayout>
        <div>Print body</div>
      </AuthenticatedLayout>
    )
    expect(screen.queryByTestId('app-sidebar')).not.toBeInTheDocument()
    expect(screen.getByTestId('session-provider')).toBeInTheDocument()
    expect(screen.getByText('Print body')).toBeInTheDocument()
  })

  it('keeps the chrome on paths the route patterns exclude', () => {
    for (const pathname of ['/beta/quarterly-review', '/beta/paper', '/beta/a/paper/b']) {
      mockPathname = pathname
      const { unmount } = render(
        <AuthenticatedLayout>
          <div>Report body</div>
        </AuthenticatedLayout>
      )
      expect(screen.getByTestId('app-sidebar')).toBeInTheDocument()
      unmount()
    }
  })

  function documentIsDark(): boolean {
    return document.documentElement.classList.contains('dark')
  }

  it('renders a dark, sidebar-free shell for a route that declares one', () => {
    mockPathname = '/alpha'
    render(
      <AuthenticatedLayout>
        <div>Wall body</div>
      </AuthenticatedLayout>
    )
    expect(screen.queryByTestId('app-sidebar')).not.toBeInTheDocument()
    expect(screen.getByText('Wall body')).toBeInTheDocument()
    expect(documentIsDark()).toBe(true)
  })

  it('leaves a normal app route on the reader default, which is light here', () => {
    mockPathname = '/queries'
    render(
      <AuthenticatedLayout>
        <div>Page body</div>
      </AuthenticatedLayout>
    )
    expect(documentIsDark()).toBe(false)
  })

  it('keeps a forced-dark route dark for a reader who prefers light', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light')
    mockPathname = '/alpha/5'
    render(
      <AuthenticatedLayout>
        <div>Wall body</div>
      </AuthenticatedLayout>
    )
    expect(documentIsDark()).toBe(true)
  })

  it('keeps a forced-light route light for a reader who prefers dark', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    mockPathname = '/beta/7/paper'
    render(
      <AuthenticatedLayout>
        <div>Print body</div>
      </AuthenticatedLayout>
    )
    expect(documentIsDark()).toBe(false)
  })

  it('keeps an embedded widget light for a reader who prefers dark', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    mockPathname = '/embed/query/3'
    render(
      <AuthenticatedLayout>
        <div>Embed body</div>
      </AuthenticatedLayout>
    )
    expect(documentIsDark()).toBe(false)
  })

  it('applies a stored dark preference to an ordinary route', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    mockPathname = '/queries'
    render(
      <AuthenticatedLayout>
        <div>Page body</div>
      </AuthenticatedLayout>
    )
    expect(documentIsDark()).toBe(true)
  })
})
