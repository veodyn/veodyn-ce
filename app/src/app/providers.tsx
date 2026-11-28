'use client'

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ConfigProvider } from '@/components/config/config-provider'
import { isAppError } from '@/lib/errorIds'
import { TooltipProvider } from '@/components/ui/tooltip'
import { VizAppContext } from '@/components/viz-app-context'
import { MapProvidersContext } from '@veodyn/viz'
import { clientMapProviders } from '@/lib/config-maps'
import { IdentifyUser } from '@/lib/observability/IdentifyUser'
import { reportQueryError } from '@/lib/observability/querySeam'
import { TelemetryProvider } from '@/lib/observability/TelemetryProvider'
import type { TelemetryClientConfig } from '@/lib/observability/telemetryConfig'
import { hydrateSession, useAuthStore, type InitialSession } from '@/stores/auth-store'
import { revalidateSessionAfter } from '@/stores/session-revalidation'
import { usesSharedDemoAccounts, type ClientConfig } from '@/lib/config-schema'
import '@/plugins'

const RETRYABLE_CLIENT_STATUSES = new Set([408, 429])

export function shouldRetry(failureCount: number, error: unknown): boolean {
  const status = isAppError(error) ? error.context.status : undefined
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return RETRYABLE_CLIENT_STATUSES.has(status) && failureCount < 3
  }
  return failureCount < 3
}

const EXECUTION_QUERY_KEYS = [['widget-data'], ['query-result']] as const

function createQueryClient() {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        reportQueryError(error, query.queryKey)
        void revalidateSessionAfter(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        reportQueryError(error, mutation.options.mutationKey ?? [])
        void revalidateSessionAfter(error)
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        refetchOnWindowFocus: true,
        retry: shouldRetry,
      },
    },
  })

  for (const key of EXECUTION_QUERY_KEYS) {
    client.setQueryDefaults(key, { refetchOnWindowFocus: false })
  }

  return client
}

function IdentityScopedQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient)

  useEffect(() => {
    return () => {
      void queryClient.cancelQueries()
      queryClient.clear()
    }
  }, [queryClient])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function useIdentityEpoch(userId: number | null): number {
  const [seen, setSeen] = useState({ userId, epoch: 0 })
  if (seen.userId !== userId) {
    setSeen({ userId, epoch: seen.userId === null ? seen.epoch : seen.epoch + 1 })
  }
  return seen.epoch
}

export function Providers({
  config,
  telemetry,
  initialSession,
  children,
}: {
  config: ClientConfig
  telemetry: TelemetryClientConfig
  initialSession: InitialSession
  children: React.ReactNode
}) {
  useState(() => hydrateSession(initialSession))

  const userId = useAuthStore((s) => s.currentUser?.id ?? null)
  const cacheEpoch = useIdentityEpoch(userId)

  const needsApiKeyHeal = initialSession?.status === 'authenticated' && initialSession.needsApiKeyHeal
  useEffect(() => {
    if (!needsApiKeyHeal) return
    void fetch('/api/auth/session', { credentials: 'include' }).catch(() => {})
  }, [needsApiKeyHeal])

  return (
    <ConfigProvider value={config}>
      <TelemetryProvider config={telemetry}>
        {!usesSharedDemoAccounts(config) && <IdentifyUser />}
        <IdentityScopedQueryProvider key={cacheEpoch}>
          <TooltipProvider>
            <MapProvidersContext.Provider value={clientMapProviders(config.map)}>
              <VizAppContext>{children}</VizAppContext>
            </MapProvidersContext.Provider>
          </TooltipProvider>
        </IdentityScopedQueryProvider>
      </TelemetryProvider>
    </ConfigProvider>
  )
}
