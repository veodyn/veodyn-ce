import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { MockDashboard } from '@/lib/mock-data'
import { useAuthStore, type CurrentUser } from '@/stores/auth-store'
import { useMockDataStore } from '@/stores/mock-data-store'
import {
  useCreateDashboard,
  useDashboard,
  useShareDashboard,
  useUnshareDashboard,
  useUpdateDashboard,
} from './use-dashboards'

const BOARD_ID = 910
const ME = 7

function board(overrides: Partial<MockDashboard> = {}): MockDashboard {
  return {
    id: BOARD_ID,
    name: 'Fleet overview',
    slug: 'fleet-overview',
    tags: ['rail'],
    is_archived: false,
    is_draft: false,
    is_favorite: true,
    can_edit: true,
    user: { id: ME, name: 'Dana', email: 'dana@example.test', profile_image_url: '' },
    widgets: [],
    dashboard_filters_enabled: true,
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
    public_url: null,
    api_key: null,
    ...overrides,
  } as MockDashboard
}

function harness() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
  const { result } = renderHook(
    () => ({
      board: useDashboard(BOARD_ID),
      create: useCreateDashboard(),
      update: useUpdateDashboard(),
      share: useShareDashboard(),
      unshare: useUnshareDashboard(),
    }),
    { wrapper: Wrapper }
  )
  return result
}

async function settled() {
  const result = harness()
  await waitFor(() => expect(result.current.board.isSuccess).toBe(true))
  return result
}

function stored(id = BOARD_ID) {
  return useMockDataStore.getState().dashboards.find((d) => d.id === id)
}

beforeEach(() => {
  useMockDataStore.setState({ dashboards: [board()] })
  useAuthStore.setState({
    currentUser: { id: ME, name: 'Dana', email: 'dana@example.test' } as CurrentUser,
  })
})

describe('creating a dashboard', () => {
  it('files the new board under whoever is signed in, not a hardcoded admin', async () => {
    useAuthStore.setState({
      currentUser: { id: 8, name: 'Sam', email: 'sam@example.test' } as CurrentUser,
    })
    const result = await settled()

    const created = await act(async () => result.current.create.mutateAsync({ name: 'New board' }))

    expect(created.user).toEqual({ id: 8, name: 'Sam', email: 'sam@example.test' })
  })

  it('derives a slug from the name rather than leaving it empty', async () => {
    const result = await settled()

    const created = await act(async () =>
      result.current.create.mutateAsync({ name: 'Weekly Ridership Review' })
    )

    expect(created.slug).toBe('weekly-ridership-review')
  })

  it('starts the board unshared and unstarred', async () => {
    const result = await settled()

    const created = await act(async () => result.current.create.mutateAsync({ name: 'New board' }))

    expect(created.public_url).toBeNull()
    expect(created.api_key).toBeNull()
    expect(created.is_favorite).toBe(false)
    expect(created.widgets).toEqual([])
  })
})

describe('renaming a dashboard', () => {
  it('resolves with the renamed board, not the one from before the write', async () => {
    const result = await settled()

    const updated = await act(async () =>
      result.current.update.mutateAsync({ id: BOARD_ID, name: 'Renamed board' })
    )

    expect(updated.name).toBe('Renamed board')
  })

  it('shows the new name on the open board without a reload', async () => {
    const result = await settled()

    await act(async () => {
      await result.current.update.mutateAsync({ id: BOARD_ID, name: 'Renamed board' })
    })

    await waitFor(() => expect(result.current.board.data?.name).toBe('Renamed board'))
  })

  it('leaves the fields it was not given alone', async () => {
    const result = await settled()

    await act(async () => {
      await result.current.update.mutateAsync({ id: BOARD_ID, name: 'Renamed board' })
    })

    await waitFor(() => expect(stored()?.name).toBe('Renamed board'))
    expect(stored()?.tags).toEqual(['rail'])
    expect(stored()?.is_favorite).toBe(true)
  })
})

describe('sharing a dashboard', () => {
  it('builds the reader link on this origin, not on a backend hostname', async () => {
    const result = await settled()

    const shared = await act(async () => result.current.share.mutateAsync({ id: BOARD_ID }))

    expect(shared.public_url).toBe(`${window.location.origin}/dashboards/public/${shared.api_key}`)
  })

  it('mints a token and stores it alongside the link', async () => {
    const result = await settled()

    const shared = await act(async () => result.current.share.mutateAsync({ id: BOARD_ID }))

    expect(shared.api_key).toMatch(/^[a-z0-9]+$/)
    expect(stored()?.api_key).toBe(shared.api_key)
    expect(stored()?.public_url).toBe(shared.public_url)
  })

  it('gives two boards two different tokens', async () => {
    useMockDataStore.setState({ dashboards: [board(), board({ id: 911, name: 'Second' })] })
    const result = await settled()

    const first = await act(async () => result.current.share.mutateAsync({ id: BOARD_ID }))
    const second = await act(async () => result.current.share.mutateAsync({ id: 911 }))

    expect(second.api_key).not.toBe(first.api_key)
  })

  it('shows the open board as shared without a reload', async () => {
    const result = await settled()

    await act(async () => {
      await result.current.share.mutateAsync({ id: BOARD_ID })
    })

    await waitFor(() => expect(result.current.board.data?.api_key).toBeTruthy())
  })

  it('clears the link and the token together when the board is unshared', async () => {
    const result = await settled()
    await act(async () => {
      await result.current.share.mutateAsync({ id: BOARD_ID })
    })
    await waitFor(() => expect(stored()?.api_key).toBeTruthy())

    await act(async () => {
      await result.current.unshare.mutateAsync(BOARD_ID)
    })

    await waitFor(() => expect(result.current.board.data?.public_url).toBeNull())
    expect(stored()?.api_key).toBeNull()
  })
})
