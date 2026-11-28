import { redashFetch, RedashError } from '@/lib/redash-server'

export interface McpCredential {
  apiKey: string | null
  session: string | null
  csrfToken: string | null
}

const EMPTY: McpCredential = { apiKey: null, session: null, csrfToken: null }

export function resolveCredential(
  authorization: string | null,
  cookie: string | null
): McpCredential {
  const explicit = parseApiKey(authorization)
  if (explicit) return { ...EMPTY, apiKey: explicit }

  const cookies = parseCookies(cookie)
  const storedKey = cookies.get('redash_api_key')
  if (storedKey) return { ...EMPTY, apiKey: storedKey }

  const session = cookies.get('session')
  if (session) {
    return { ...EMPTY, session, csrfToken: cookies.get('csrf_token') ?? null }
  }

  return EMPTY
}

export function parseApiKey(authorization: string | null): string | null {
  if (!authorization) return null
  const match = authorization.match(/^(?:Key|Bearer)\s+(.+)$/i)
  return match ? match[1].trim() : null
}

export function parseCookies(header: string | null): Map<string, string> {
  const jar = new Map<string, string>()
  if (!header) return jar
  for (const pair of header.split(';')) {
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const name = pair.slice(0, eq).trim()
    const value = pair.slice(eq + 1).trim()
    if (name && value) jar.set(name, value)
  }
  return jar
}

export function hasCredential(credential: McpCredential): boolean {
  return Boolean(credential.apiKey || credential.session)
}

export class McpUnauthorized extends Error {}

export async function callRedash<T>(
  path: string,
  credential: McpCredential,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  const headers: Record<string, string> = {}
  if (credential.apiKey) {
    headers.Authorization = `Key ${credential.apiKey}`
  } else if (credential.csrfToken) {
    headers['X-CSRF-TOKEN'] = credential.csrfToken
  }

  const response = await redashFetch(path, {
    method: init.method,
    body: init.body,
    cookie: credential.session ? `session=${credential.session}` : null,
    headers,
    signal: init.signal,
  })

  if (response.status === 401 || response.status === 403) {
    throw new McpUnauthorized(
      'The query service refused this credential for that object. Check that the API key belongs to a user who can see it.'
    )
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    if (response.status === 404 && /please login/i.test(body)) {
      throw new McpUnauthorized(
        'The query service did not recognise this credential. Check the API key: it is the one on your profile page, sent as `Authorization: Key <key>`.'
      )
    }
    throw new RedashError(response.status, body)
  }
  return (await response.json()) as T
}
