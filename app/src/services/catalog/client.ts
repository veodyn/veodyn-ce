import { AppError, ErrorIds, isAppError } from '@/lib/errorIds'
import type { Dataset, DomainHub } from '@/types/catalog'
import type { Capture } from '@/types/capture'

function wrapCatalogError(error: unknown): Error {
  if (isAppError(error)) return error
  if (error instanceof Error && error.name === 'AbortError') return error
  return new AppError(ErrorIds.CATALOG_FETCH_FAILED, 'catalog request failed', {
    cause: error instanceof Error ? error.message : String(error),
  })
}

export async function fetchCatalog(
  opts: { q?: string; signal?: AbortSignal } = {}
): Promise<Dataset[]> {
  const url = opts.q ? `/api/catalog?q=${encodeURIComponent(opts.q)}` : '/api/catalog'
  try {
    const res = await fetch(url, { credentials: 'include', signal: opts.signal })
    if (!res.ok) {
      throw new AppError(ErrorIds.CATALOG_FETCH_FAILED, `catalog fetch failed (${res.status})`, {
        status: res.status,
      })
    }
    return (await res.json()) as Dataset[]
  } catch (error) {
    throw wrapCatalogError(error)
  }
}

export async function fetchDataset(
  id: string,
  opts: { signal?: AbortSignal } = {}
): Promise<Dataset | null> {
  const all = await fetchCatalog({ signal: opts.signal })
  return all.find((d) => d.id === id) ?? null
}

export async function fetchDomainHubs(
  opts: { signal?: AbortSignal } = {}
): Promise<DomainHub[]> {
  try {
    const res = await fetch('/api/domains', { credentials: 'include', signal: opts.signal })
    if (!res.ok) {
      throw new AppError(
        ErrorIds.CATALOG_FETCH_FAILED,
        `domain hubs fetch failed (${res.status})`,
        { status: res.status }
      )
    }
    return (await res.json()) as DomainHub[]
  } catch (error) {
    throw wrapCatalogError(error)
  }
}

export async function fetchDomainHub(
  key: string,
  opts: { signal?: AbortSignal } = {}
): Promise<DomainHub | null> {
  try {
    const res = await fetch(`/api/domains/${encodeURIComponent(key)}`, {
      credentials: 'include',
      signal: opts.signal,
    })
    if (res.status === 404) return null
    if (!res.ok) {
      throw new AppError(
        ErrorIds.CATALOG_FETCH_FAILED,
        `domain hub fetch failed (${res.status})`,
        { status: res.status }
      )
    }
    return (await res.json()) as DomainHub
  } catch (error) {
    throw wrapCatalogError(error)
  }
}

export async function setCaptureExpectation(
  captureId: string,
  expectedIntervalSeconds: number | null,
  opts: { signal?: AbortSignal } = {}
): Promise<void> {
  try {
    const res = await fetch(`/api/captures?captureId=${encodeURIComponent(captureId)}`, {
      method: 'PUT',
      credentials: 'include',
      signal: opts.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedIntervalSeconds }),
    })
    if (!res.ok) {
      throw new AppError(ErrorIds.CATALOG_FETCH_FAILED, `capture expectation failed (${res.status})`, {
        status: res.status,
      })
    }
  } catch (error) {
    throw wrapCatalogError(error)
  }
}

export async function setCaptureAlert(
  captureId: string,
  armed: boolean,
  opts: { signal?: AbortSignal } = {}
): Promise<void> {
  try {
    const res = await fetch(`/api/captures?captureId=${encodeURIComponent(captureId)}&resource=alert`, {
      method: 'PUT',
      credentials: 'include',
      signal: opts.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ armed }),
    })
    if (!res.ok) {
      throw new AppError(ErrorIds.CATALOG_FETCH_FAILED, `capture alert failed (${res.status})`, {
        status: res.status,
      })
    }
  } catch (error) {
    throw wrapCatalogError(error)
  }
}

export async function fetchCaptures(opts: { signal?: AbortSignal } = {}): Promise<Capture[]> {
  try {
    const res = await fetch('/api/captures', { credentials: 'include', signal: opts.signal })
    if (!res.ok) {
      throw new AppError(ErrorIds.CATALOG_FETCH_FAILED, `captures fetch failed (${res.status})`, {
        status: res.status,
      })
    }
    return (await res.json()) as Capture[]
  } catch (error) {
    throw wrapCatalogError(error)
  }
}
