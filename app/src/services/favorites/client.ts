import { favoritableKinds } from '@/features/favorite-kinds'
import { AppError, ErrorIds, isAppError } from '@/lib/errorIds'

export type VeodynFavorites = Record<string, string[]>

function wrapError(error: unknown): Error {
  if (isAppError(error)) return error
  if (error instanceof Error && error.name === 'AbortError') return error
  return new AppError(ErrorIds.FAVORITES_REQUEST_FAILED, 'favorites request failed', {
    cause: error instanceof Error ? error.message : String(error),
  })
}

export async function fetchFavorites(
  opts: { signal?: AbortSignal } = {}
): Promise<VeodynFavorites> {
  try {
    const res = await fetch('/api/favorites', { credentials: 'include', signal: opts.signal })
    if (!res.ok) {
      throw new AppError(ErrorIds.FAVORITES_REQUEST_FAILED, `favorites fetch failed (${res.status})`, {
        status: res.status,
      })
    }
    const body = (await res.json()) as Record<string, unknown>
    const favorites: VeodynFavorites = {}
    for (const kind of favoritableKinds()) favorites[kind] = []
    for (const [kind, ids] of Object.entries(body)) {
      if (Array.isArray(ids)) favorites[kind] = ids.filter((id): id is string => typeof id === 'string')
    }
    return favorites
  } catch (error) {
    throw wrapError(error)
  }
}

export async function setFavorite(
  type: string,
  id: string,
  favorite: boolean,
  opts: { signal?: AbortSignal } = {}
): Promise<void> {
  try {
    const res = await fetch(`/api/favorites/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, {
      method: favorite ? 'POST' : 'DELETE',
      credentials: 'include',
      signal: opts.signal,
    })
    if (!res.ok) {
      throw new AppError(ErrorIds.FAVORITES_REQUEST_FAILED, `favorite write failed (${res.status})`, {
        status: res.status,
        type,
        id,
      })
    }
  } catch (error) {
    throw wrapError(error)
  }
}
