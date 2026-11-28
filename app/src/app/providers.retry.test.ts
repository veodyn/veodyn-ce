import { describe, expect, it } from 'vitest'
import { AppError, ErrorIds } from '@/lib/errorIds'
import { shouldRetry } from './providers'

const withStatus = (status: number) =>
  new AppError(ErrorIds.CATALOG_FETCH_FAILED, `failed (${status})`, { status })

describe('shouldRetry', () => {
  it('does not retry a settled 4xx', () => {
    expect(shouldRetry(0, withStatus(404))).toBe(false)
    expect(shouldRetry(0, withStatus(401))).toBe(false)
    expect(shouldRetry(0, withStatus(403))).toBe(false)
    expect(shouldRetry(0, withStatus(400))).toBe(false)
  })

  it('retries the two 4xx that mean "not now" rather than "not ever"', () => {
    expect(shouldRetry(0, withStatus(408))).toBe(true)
    expect(shouldRetry(0, withStatus(429))).toBe(true)
    expect(shouldRetry(3, withStatus(429))).toBe(false)
  })

  it('keeps retrying a 5xx, which is what the default was right about', () => {
    expect(shouldRetry(0, withStatus(503))).toBe(true)
    expect(shouldRetry(2, withStatus(500))).toBe(true)
    expect(shouldRetry(3, withStatus(500))).toBe(false)
  })

  it('retries an error carrying no status at all', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(0, new AppError(ErrorIds.CATALOG_FETCH_FAILED, 'no status'))).toBe(true)
    expect(shouldRetry(3, new TypeError('Failed to fetch'))).toBe(false)
  })
})
