import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/',
}))

import { Providers } from './providers'
import { SessionProvider } from '@/components/auth/session-provider'
import { useAuthStore } from '@/stores/auth-store'
import type { SessionPayload } from '@/stores/auth-identity'
import { defaultClientConfig } from '@/stores/auth-identity'
import { NEUTRAL_CONFIG, toClientConfig } from '@/lib/config-schema'
import type { TelemetryClientConfig } from '@/lib/observability/telemetryConfig'

const telemetryOff: TelemetryClientConfig = {
  key: '',
  host: '',
  release: '',
  commit: '',
  org: '',
  disabled: true,
  consoleForwarding: false,
}

const PAYLOAD: SessionPayload = {
  user: { id: 7, name: 'Ada', email: 'ada@example.test', permissions: ['create_query'] },
  client_config: {},
  messages: [],
}

afterEach(() => {
  useAuthStore.setState({
    currentUser: null,
    isAuthenticated: false,
    isLoading: true,
    clientConfig: defaultClientConfig,
  })
})

function ssr(initialSession: Parameters<typeof Providers>[0]['initialSession']) {
  return renderToString(
    <Providers
      config={toClientConfig(NEUTRAL_CONFIG)}
      telemetry={telemetryOff}
      initialSession={initialSession}
    >
      <SessionProvider>
        <p>the app</p>
      </SessionProvider>
    </Providers>
  )
}

describe('server rendering with a session the server already read', () => {
  it('hydrates the store, so nothing asks the network for the session', () => {
    ssr({ status: 'authenticated', payload: PAYLOAD, needsApiKeyHeal: false })

    const state = useAuthStore.getState()
    expect(state.isLoading).toBe(false)
    expect(state.isAuthenticated).toBe(true)
    expect(state.currentUser?.id).toBe(7)
  })

  it('still emits the interstitial rather than the app, because of the zustand server snapshot', () => {
    const html = ssr({ status: 'authenticated', payload: PAYLOAD, needsApiKeyHeal: false })

    expect(html).toContain('Loading session')
    expect(html).not.toContain('the app')
  })

  it('survives a Redash payload whose user shape is not what the cast claims', () => {
    const bad = { user: { id: 7, permissions: {} }, client_config: {}, messages: [] }

    expect(() =>
      ssr({ status: 'authenticated', payload: bad as SessionPayload, needsApiKeyHeal: false })
    ).not.toThrow()
    expect(useAuthStore.getState().isLoading).toBe(true)
    expect(useAuthStore.getState().clientConfig).toBe(defaultClientConfig)
  })
})
