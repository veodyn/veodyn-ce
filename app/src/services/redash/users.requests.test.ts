import { describe, expect, it, vi, beforeEach } from 'vitest'
import { list } from './users'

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
