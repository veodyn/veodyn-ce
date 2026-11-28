import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import { featureList } from '@/features'
import { useToggleFavorite, useVeodynFavorites } from '@/hooks/use-favorites'
import { useMockDataStore } from '@/stores/mock-data-store'
import { resetStores } from '@/test/utils'

afterEach(resetStores)

const contributors = featureList().filter(
  (feature) => feature.slots?.['favorites.section'] !== undefined
)

const kinds = contributors
  .map((feature) => feature.searchType?.type)
  .filter((kind): kind is string => kind !== undefined)

function harness() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return renderHook(() => ({ toggle: useToggleFavorite(), favorites: useVeodynFavorites() }), {
    wrapper: Wrapper,
  })
}

describe('the favoritable kinds this build has', () => {
  it('gives every contributing feature a kind to be addressed by', () => {
    const nameless = contributors.filter((feature) => feature.searchType === undefined)
    expect(nameless.map((feature) => feature.id)).toEqual([])
  })

  it('spells each kind once across the installed features', () => {
    expect([...new Set(kinds)]).toEqual(kinds)
  })
})

describe('a star written under the kind the descriptor names', () => {
  it('comes back under that same kind, with no translation in between', async () => {
    for (const kind of kinds) {
      const { result } = harness()
      await waitFor(() => expect(result.current.favorites.data).toBeDefined())

      const id = `round-trip-${kind}`
      await act(async () => {
        await result.current.toggle.mutateAsync({ type: kind, id, favorite: true })
      })

      await waitFor(() => {
        expect(result.current.favorites.data?.[kind]).toContain(id)
      })
      expect(useMockDataStore.getState().favorites.sidecar[kind]).toContain(id)
    }
  })
})
