import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ApiError } from '@/services/api-client'
import { get as getUser, list } from './users'

const get = vi.fn()
const post = vi.fn()

vi.mock('@/services/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/api-client')>()),
  redashApi: {
    get: (path: string, options?: unknown) => get(path, options),
    post: (path: string, data?: unknown) => post(path, data),
  },
}))

const RAW = { id: 4, name: 'Ada', email: 'ada@example.com', groups: [1] }

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue({ count: 1, page: 1, page_size: 250, results: [RAW] })
  post.mockResolvedValue(RAW)
})

function paramsOfLastGet(): Record<string, unknown> {
  return (get.mock.calls.at(-1)?.[1] as { params: Record<string, unknown> }).params
}

describe('users.list', () => {
  it('reads one large page instead of the backend default', async () => {
    await list()

    expect(get.mock.calls[0][0]).toBe('users')
    expect(paramsOfLastGet()).toEqual({ page: 1, page_size: 250 })
  })

  it('asks for disabled users with the disabled flag', async () => {
    await list('disabled')

    expect(paramsOfLastGet()).toEqual({ page: 1, page_size: 250, disabled: true })
  })

  it('asks for pending invitations with the pending flag', async () => {
    await list('pending')

    expect(paramsOfLastGet()).toEqual({ page: 1, page_size: 250, pending: true })
  })

  it('sends no filter flag for the active list', async () => {
    await list('active')

    expect(paramsOfLastGet()).toEqual({ page: 1, page_size: 250 })
  })

  it('keeps the backend count and normalizes every row', async () => {
    get.mockResolvedValue({
      count: 2,
      page: 1,
      page_size: 250,
      results: [RAW, { ...RAW, id: 5, groups: [{ id: 3 }] }],
    })

    const page = await list()

    expect(page.count).toBe(2)
    expect(page.results.map((u) => u.groups)).toEqual([[1], [3]])
  })
})

describe('users.get', () => {
  it('reads the member path and normalizes the row', async () => {
    get.mockResolvedValue(RAW)

    await expect(getUser(4)).resolves.toMatchObject({ id: 4, auth_type: 'password' })
    expect(get).toHaveBeenCalledWith('users/4', undefined)
  })

  it('answers null for a user that does not exist', async () => {
    get.mockRejectedValue(new ApiError(404, 'Not found'))

    await expect(getUser(999)).resolves.toBeNull()
  })

  it('rethrows anything that is not a 404', async () => {
    get.mockRejectedValue(new ApiError(403, 'Forbidden'))

    await expect(getUser(4)).rejects.toThrow('Forbidden')
  })
})
