import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@/services/redash/config', () => ({ USE_REAL_API: true }))
vi.mock('@/services/redash/users', () => ({
  list: vi.fn(),
  get: vi.fn(),
}))

import type { MockUser } from '@/lib/mock-data'
import * as usersService from '@/services/redash/users'
import {
  useUser,
  useUsers,
} from './use-users'

const USER_ID = 42

function user(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: USER_ID,
    name: 'Dana Ortiz',
    email: 'dana@example.test',
    profile_image_url: '',
    groups: [2],
    api_key: 'k',
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
    is_disabled: false,
    is_invitation_pending: false,
    active_at: '',
    is_email_verified: true,
    auth_type: 'password',
    ...overrides,
  }
}

function harness(filter?: 'active' | 'pending' | 'disabled') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
  const { result } = renderHook(
    () => ({
      list: useUsers(filter),
      detail: useUser(USER_ID),
    }),
    { wrapper: Wrapper }
  )
  return { qc, result }
}

async function settled(filter?: 'active' | 'pending' | 'disabled') {
  const h = harness(filter)
  await waitFor(() => {
    expect(h.result.current.list.isSuccess).toBe(true)
    expect(h.result.current.detail.isSuccess).toBe(true)
  })
  return h
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(usersService.list).mockResolvedValue({ count: 1, results: [user()] })
  vi.mocked(usersService.get).mockResolvedValue(user())
})

describe('reading users from a backend that refuses', () => {
  it('surfaces a rejected list as an error rather than as no rows', async () => {
    vi.mocked(usersService.list).mockRejectedValue(new Error('502 from Redash'))
    const { result } = harness()

    await waitFor(() => expect(result.current.list.isError).toBe(true))
    expect(result.current.list.data).toBeUndefined()
  })

  it('reports an org with no users as a success carrying zero rows', async () => {
    vi.mocked(usersService.list).mockResolvedValue({ count: 0, results: [] })
    const { result } = harness()

    await waitFor(() => expect(result.current.list.isSuccess).toBe(true))
    expect(result.current.list.isError).toBe(false)
    expect(result.current.list.data).toEqual({ count: 0, results: [] })
  })

  it('surfaces a rejected detail read as an error too', async () => {
    vi.mocked(usersService.get).mockRejectedValue(new Error('500'))
    const { result } = harness()

    await waitFor(() => expect(result.current.detail.isError).toBe(true))
    expect(result.current.detail.data).toBeUndefined()
  })
})

describe('reading users', () => {
  it('passes the tab filter to the backend instead of filtering client-side', async () => {
    await settled('disabled')

    expect(vi.mocked(usersService.list)).toHaveBeenCalledWith('disabled')
  })

  it('caches the pending tab apart from the disabled one', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(
      () => ({ pending: useUsers('pending'), disabled: useUsers('disabled') }),
      { wrapper: Wrapper }
    )

    await waitFor(() => {
      expect(result.current.pending.isSuccess).toBe(true)
      expect(result.current.disabled.isSuccess).toBe(true)
    })
    expect(vi.mocked(usersService.list).mock.calls).toEqual([['pending'], ['disabled']])
  })

  it('does not read a user before there is an id to read', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useUser(undefined), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      ),
    })

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))
    expect(vi.mocked(usersService.get)).not.toHaveBeenCalled()
  })
})
