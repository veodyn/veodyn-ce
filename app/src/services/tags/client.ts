import { AppError, ErrorIds, isAppError } from '@/lib/errorIds'
import type { TagSuggestion } from '@/lib/tags'

export type TaggableObjectType = 'kpi' | 'report' | 'dataset' | 'message'

export type RedashTagScope = 'queries' | 'dashboards'

export const TagErrorCause = {
  RESERVED_PREFIX: 'VEODYN_TAG_PREFIX_RESERVED',
  TAG_TOO_LONG: 'VEODYN_TAG_TOO_LONG',
  TOO_MANY_TAGS: 'VEODYN_TOO_MANY_TAGS',
  INVALID_REQUEST: 'VEODYN_INVALID_REQUEST',
  REPORT_EDIT_LOCKED: 'VEODYN_REPORT_EDIT_LOCKED',
  MESSAGE_EDIT_LOCKED: 'VEODYN_MESSAGE_EDIT_LOCKED',
} as const

export function tagErrorCause(error: unknown): string | undefined {
  if (!isAppError(error)) return undefined
  const cause = error.context.errorId
  return typeof cause === 'string' ? cause : undefined
}

async function readErrorCause(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { error?: { id?: unknown } }
    const id = body?.error?.id
    return typeof id === 'string' ? id : undefined
  } catch {
    return undefined
  }
}

function wrapTagError(error: unknown, message: string): Error {
  if (isAppError(error)) return error
  if (error instanceof Error && error.name === 'AbortError') return error
  return new AppError(ErrorIds.API_UPSTREAM_FAILED, message, {
    cause: error instanceof Error ? error.message : String(error),
  })
}

export function readVocabulary(body: unknown): TagSuggestion[] {
  const raw = Array.isArray(body) ? body : (body as { tags?: unknown })?.tags
  if (!Array.isArray(raw)) return []
  return raw
    .filter((entry): entry is { name: string; count?: unknown } =>
      typeof (entry as { name?: unknown })?.name === 'string'
    )
    .map((entry) => ({
      name: entry.name,
      count: typeof entry.count === 'number' ? entry.count : 0,
    }))
}

async function getVocabulary(url: string, signal?: AbortSignal): Promise<TagSuggestion[]> {
  try {
    const res = await fetch(url, { credentials: 'include', signal })
    if (!res.ok) {
      throw new AppError(ErrorIds.API_UPSTREAM_FAILED, `tag vocabulary fetch failed (${res.status})`, {
        status: res.status,
        url,
      })
    }
    return readVocabulary(await res.json())
  } catch (error) {
    throw wrapTagError(error, 'tag vocabulary request failed')
  }
}

export function fetchTagVocabulary(
  opts: { signal?: AbortSignal } = {}
): Promise<TagSuggestion[]> {
  return getVocabulary('/api/tags', opts.signal)
}

export function fetchRedashTagVocabulary(
  scope: RedashTagScope,
  opts: { signal?: AbortSignal } = {}
): Promise<TagSuggestion[]> {
  return getVocabulary(`/api/node/${scope}/tags`, opts.signal)
}

export async function putObjectTags(
  objectType: TaggableObjectType,
  objectId: string,
  tags: string[],
  opts: { signal?: AbortSignal } = {}
): Promise<string[]> {
  const url = `/api/tags/${objectType}/${encodeURIComponent(objectId)}`
  try {
    const res = await fetch(url, {
      method: 'PUT',
      credentials: 'include',
      signal: opts.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tags }),
    })
    if (!res.ok) {
      throw new AppError(ErrorIds.API_UPSTREAM_FAILED, `tag write failed (${res.status})`, {
        status: res.status,
        errorId: await readErrorCause(res),
        objectType,
        objectId,
      })
    }
    const body = (await res.json()) as unknown
    const stored = Array.isArray(body) ? body : (body as { tags?: unknown })?.tags
    return Array.isArray(stored) ? stored.filter((t): t is string => typeof t === 'string') : []
  } catch (error) {
    throw wrapTagError(error, 'tag write request failed')
  }
}
