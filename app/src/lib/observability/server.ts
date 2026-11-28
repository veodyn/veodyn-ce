import { PostHog } from 'posthog-node'
import { env } from '@/lib/env'
import { isAppError } from '@/lib/errorIds'
import { scrubProperties } from './scrub'

let client: PostHog | null = null

function getClient(): PostHog | null {
  if (env.DISABLE_TELEMETRY || env.POSTHOG_KEY.length === 0 || env.POSTHOG_HOST.length === 0) {
    return null
  }
  if (client === null) {
    client = new PostHog(env.POSTHOG_KEY, { host: env.POSTHOG_HOST, flushAt: 1, flushInterval: 0 })
  }
  return client
}

export function resetServerClient(): void {
  client = null
}

export function captureServerError(
  actorId: string | null,
  error: unknown,
  props: Record<string, unknown> = {},
  signal?: AbortSignal,
): void {
  if (signal?.aborted === true) return
  const c = getClient()
  if (c === null) return
  try {
    c.captureException(
      error,
      actorId ?? 'anonymous',
      scrubProperties({ ...props, errorId: isAppError(error) ? error.id : '' }),
    )
  } catch (e) {
    console.warn('[telemetry] server capture failed', e)
  }
}
