import { env } from './env'
import { AppError, ErrorIds } from './errorIds'

export const REDASH_URL = env.REDASH_URL

export type RedashPermission = 'admin' | 'super_admin'

export interface VerifiedSession {
  id: number
  permissions: string[]
}

export const INTERNAL_KEY_ENDPOINTS = {
  '/status.json': 'super_admin',
  '/api/admin/queries/outdated': 'super_admin',
  '/api/admin/queries/rq_status': 'super_admin',
} as const satisfies Record<string, RedashPermission>

export type InternalKeyPath = keyof typeof INTERNAL_KEY_ENDPOINTS

export class RedashError extends Error {
  constructor(
    public status: number,
    public body: string
  ) {
    super(`Redash ${status}: ${body}`)
    this.name = 'RedashError'
  }
}

export interface RedashFetchOptions {
  method?: string
  body?: unknown
  headers?: Record<string, string>
  cookie?: string | null
  internalKeyFor?: VerifiedSession
  signal?: AbortSignal
}

function internalApiKeyFor(path: string, session: VerifiedSession): string {
  const required: RedashPermission | undefined =
    INTERNAL_KEY_ENDPOINTS[path as InternalKeyPath]

  if (!required) {
    throw new AppError(
      ErrorIds.AUTH_INTERNAL_KEY_UNGATED,
      'Refusing the internal API key for a path with no declared Redash gate.',
      { path }
    )
  }
  if (!session.permissions.includes(required)) {
    throw new AppError(
      ErrorIds.AUTH_FORBIDDEN,
      'Refusing the internal API key for a session weaker than the Redash gate.',
      { path, required, userId: session.id }
    )
  }

  const key = env.REDASH_INTERNAL_API_KEY || env.REDASH_API_KEY
  if (!key) {
    throw new AppError(
      ErrorIds.CFG_ENV_MISSING,
      'REDASH_INTERNAL_API_KEY is not configured.',
      { path }
    )
  }
  return key
}

export async function redashFetch(
  path: string,
  options: RedashFetchOptions = {}
): Promise<Response> {
  const { method = 'GET', body, headers = {}, cookie, internalKeyFor, signal } = options

  const reqHeaders: Record<string, string> = { ...headers }

  if (internalKeyFor) {
    reqHeaders['Authorization'] = `Key ${internalApiKeyFor(path, internalKeyFor)}`
  } else if (cookie) {
    reqHeaders['Cookie'] = cookie
  }

  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json'
  }

  return fetch(`${REDASH_URL}${path}`, {
    method,
    headers: reqHeaders,
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
    redirect: 'manual',
    cache: 'no-store',
    signal,
  })
}

export function parseSetCookieHeaders(response: Response): Map<string, string> {
  const result = new Map<string, string>()
  const setCookies = response.headers.getSetCookie?.() ?? []
  for (const raw of setCookies) {
    const [nameValue] = raw.split(';')
    const eqIdx = nameValue.indexOf('=')
    if (eqIdx > 0) {
      result.set(nameValue.slice(0, eqIdx).trim(), nameValue.slice(eqIdx + 1).trim())
    }
  }
  return result
}

export function buildCookieHeader(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
}

export function forwardSetCookies(from: Response, to: Response): void {
  const setCookies = from.headers.getSetCookie?.() ?? []
  for (const raw of setCookies) {
    to.headers.append('Set-Cookie', raw)
  }
}

export async function requireSession(
  cookie: string | null,
  signal?: AbortSignal
): Promise<{ id: number } | null> {
  if (!cookie) return null
  try {
    const res = await redashFetch('/api/session', { cookie, signal })
    if (!res.ok) return null
    const data = await res.json()
    const id = data?.user?.id
    return typeof id === 'number' ? { id } : null
  } catch {
    return null
  }
}

export async function requirePermission(
  cookie: string | null,
  permission: RedashPermission,
  signal?: AbortSignal
): Promise<VerifiedSession | null> {
  if (!cookie) return null
  try {
    const res = await redashFetch('/api/session', { cookie, signal })
    if (!res.ok) return null
    const data = await res.json()
    const permissions: unknown = data?.user?.permissions
    const id: unknown = data?.user?.id
    if (typeof id !== 'number' || !Array.isArray(permissions)) return null
    if (!permissions.includes(permission)) return null
    return { id, permissions }
  } catch {
    return null
  }
}
