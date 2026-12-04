import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { MockUser } from '@/lib/mock-data'
import { useMockDataStore } from '@/stores/mock-data-store'
import {
  useUser,
  useUsers,
} from './use-users'

function user(id: number, name: string, overrides: Partial<MockUser> = {}): MockUser {
  return {
    id,
    name,
    email: `${name.toLowerCase()}@example.test`,
    profile_image_url: '',
    groups: [2],
    api_key: `k-${id}`,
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

const ACTIVE = user(1, 'Active')
const INVITED = user(2, 'Invited', { is_invitation_pending: true })
const DISABLED = user(3, 'Disabled', { is_disabled: true })

function harness(filter?: 'active' | 'pending' | 'disabled', detailId = ACTIVE.id) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
  const { result } = renderHook(
    () => ({
      list: useUsers(filter),
      detail: useUser(detailId),
    }),
    { wrapper: Wrapper }
  )
  return { qc, result }
}

async function settled(filter?: 'active' | 'pending' | 'disabled', detailId = ACTIVE.id) {
  const h = harness(filter, detailId)
  await waitFor(() => {
    expect(h.result.current.list.isSuccess).toBe(true)
    expect(h.result.current.detail.isSuccess).toBe(true)
  })
  return h
}

function names(rows: { results: MockUser[] } | undefined) {
  return rows?.results.map((u) => u.name)
}

beforeEach(() => {
  useMockDataStore.setState({ users: [ACTIVE, INVITED, DISABLED] })
})

describe('which tab a user lands on', () => {
  it('keeps the invited and the disabled out of the default tab', async () => {
    const { result } = await settled()

    expect(names(result.current.list.data)).toEqual(['Active'])
    expect(result.current.list.data?.count).toBe(1)
  })

  it('treats an explicit active filter the same as no filter', async () => {
    const { result } = await settled('active')

    expect(names(result.current.list.data)).toEqual(['Active'])
  })

  it('shows only outstanding invitations under pending', async () => {
    const { result } = await settled('pending')

    expect(names(result.current.list.data)).toEqual(['Invited'])
  })

  it('shows only disabled accounts under disabled', async () => {
    const { result } = await settled('disabled')

    expect(names(result.current.list.data)).toEqual(['Disabled'])
  })

  it('keeps a disabled invitee out of the active tab', async () => {
    useMockDataStore.setState({ users: [user(4, 'Both', { is_disabled: true, is_invitation_pending: true })] })
    const { result } = await settled()

    expect(names(result.current.list.data)).toEqual([])
    expect(result.current.list.isError).toBe(false)
  })

  it('answers null for a user id nothing matches, rather than throwing', async () => {
    const { result } = await settled(undefined, 999)

    expect(result.current.detail.data).toBeNull()
    expect(result.current.detail.isError).toBe(false)
  })
})
