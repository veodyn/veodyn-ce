import { ReactElement } from 'react'
import { render, RenderResult } from '@testing-library/react'
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfigProvider } from '@/components/config/config-provider'
import { VizAppContext } from '@/components/viz-app-context'
import { NEUTRAL_CONFIG, toClientConfig, type ClientConfig } from '@/lib/config-schema'
import { useAuthStore, type CurrentUser, type Permission } from '@/stores/auth-store'
import { mockPublishAttempts, mockPublishedFeeds, mockUsers } from '@/lib/mock-data'
import { useMockDataStore } from '@/stores/mock-data-store'
import { reapplyMockData } from '@/stores/mock-data-hydration'

export function resetStores() {
  useAuthStore.setState({ isAuthenticated: false, isLoading: false, currentUser: null })
  useMockDataStore.setState({
    accessGrants: { queries: {}, dashboards: {} },
    publishedFeeds: [...mockPublishedFeeds],
    publishAttempts: { ...mockPublishAttempts },
  })
  reapplyMockData(useMockDataStore)
}

export function signInAsAdmin(overrides: Partial<CurrentUser> = {}): CurrentUser {
  const permissions: Permission[] = ['admin', 'create_query', 'create_dashboard']
  const admin: CurrentUser = {
    ...mockUsers[0],
    permissions,
    isAdmin: true,
    hasPermission: (permission) => permissions.includes(permission),
    canEdit: () => true,
    canCreate: () => true,
    ...overrides,
  }
  useAuthStore.setState({ currentUser: admin, isAuthenticated: true, isLoading: false })
  return admin
}

const NEUTRAL_CLIENT_CONFIG = toClientConfig(NEUTRAL_CONFIG)

function refuses(method: string): never {
  throw new Error(`router.${method}() needs vi.mock('next/navigation') in this test`)
}

const STUB_ROUTER: AppRouterInstance = {
  push: () => refuses('push'),
  replace: () => refuses('replace'),
  back: () => refuses('back'),
  forward: () => refuses('forward'),
  refresh: () => refuses('refresh'),
  prefetch: () => {},
  bfcacheId: 'test-router',
}

export function renderWithProviders(
  ui: ReactElement,
  opts: { authenticated?: boolean; config?: Partial<ClientConfig> } = {}
): RenderResult {
  const { authenticated = true, config } = opts
  useAuthStore.setState({ isAuthenticated: authenticated, isLoading: false })

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  const value: ClientConfig = config
    ? { ...NEUTRAL_CLIENT_CONFIG, ...config }
    : NEUTRAL_CLIENT_CONFIG

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <ConfigProvider value={value}>
        <AppRouterContext.Provider value={STUB_ROUTER}>
          <QueryClientProvider client={queryClient}>
            <VizAppContext>{children}</VizAppContext>
          </QueryClientProvider>
        </AppRouterContext.Provider>
      </ConfigProvider>
    )
  }

  return render(ui, { wrapper: Wrapper })
}
