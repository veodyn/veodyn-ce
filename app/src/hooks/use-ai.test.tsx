import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider } from '@/components/config/config-provider'
import {
  NEUTRAL_CONFIG,
  toClientConfig,
  type ClientConfig,
} from '@/lib/config-schema'
import { useAiEnabled } from './use-ai'

function clientConfig(enabled: boolean): ClientConfig {
  return {
    ...toClientConfig(NEUTRAL_CONFIG),
    ai: { enabled },
  }
}

function wrapper(enabled: boolean) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  })

  return function TestProviders({ children }: { children: ReactNode }) {
    return (
      <ConfigProvider value={clientConfig(enabled)}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </ConfigProvider>
    )
  }
}

describe('AI hooks', () => {
  it.each([
    [true, true],
    [false, false],
  ])('useAiEnabled returns %s when config is %s', (enabled, expected) => {
    const { result } = renderHook(() => useAiEnabled(), {
      wrapper: wrapper(enabled),
    })

    expect(result.current).toBe(expected)
  })
})
