import { readCappedJson } from './capped-body'

let apiKey: string | null = null

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/csrf_token=([^;]+)/)
  return match ? match[1] : null
}

interface RequestOptions {
  params?: Record<string, string | number | boolean | undefined | Array<string | number>>
  data?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  maxBytes?: number
}

async function request<T = unknown>(
  method: string,
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const url = new URL(`/api/node/${path}`, window.location.origin)

  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (value === undefined) continue
      if (Array.isArray(value)) {
        for (const v of value) url.searchParams.append(key, String(v))
      } else {
        url.searchParams.set(key, String(value))
      }
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  const csrf = getCsrfToken()
  if (csrf) {
    headers['X-CSRF-TOKEN'] = csrf
  }

  if (apiKey) {
    headers['Authorization'] = `Key ${apiKey}`
  }

  const fetchOptions: RequestInit = {
    method,
    headers,
    credentials: 'include',
    signal: options.signal,
  }

  if (options.data && method !== 'GET') {
    fetchOptions.body = JSON.stringify(options.data)
  }

  const response = await fetch(url.toString(), fetchOptions)

  if (response.status === 400) {
    const text = await response.text()
    if (text.includes('CSRF')) {
      await fetch('/api/node/ping', { credentials: 'include' })
      return request(method, path, options)
    }
    throw new ApiError(400, errorMessage(text, 400))
  }

  if (response.status === 401) {
    if (typeof window !== 'undefined' && path !== 'session' && !apiKey) {
      window.location.href = '/?session_expired=1'
    }
    throw new ApiError(401, 'Session expired')
  }

  if (response.status === 409) {
    throw new ApiError(
      409,
      'This item was changed by someone else since you loaded it. Reload the page and re-apply your changes.'
    )
  }

  if (!response.ok) {
    throw new ApiError(response.status, errorMessage(await response.text(), response.status))
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T
  }

  if (options.maxBytes !== undefined) return readCappedJson<T>(response, options.maxBytes, options.signal)
  return response.json()
}

function errorMessage(body: string, status: number): string {
  const trimmed = body.trim()
  if (trimmed) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (parsed && typeof parsed === 'object') {
        const { message, error } = parsed as { message?: unknown; error?: unknown }
        if (typeof message === 'string' && message.trim()) return message.trim()
        if (typeof error === 'string' && error.trim()) return error.trim()
      }
    } catch {
    }
    return trimmed
  }
  return `Request failed (${status})`
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

export const redashApi = {
  get: <T = unknown>(path: string, options?: RequestOptions) =>
    request<T>('GET', path, options),

  post: <T = unknown>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, { ...options, data }),

  put: <T = unknown>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, { ...options, data }),

  delete: <T = unknown>(path: string, options?: RequestOptions) =>
    request<T>('DELETE', path, options),

  patch: <T = unknown>(path: string, data?: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, { ...options, data }),

  setApiKey: (key: string | null) => {
    apiKey = key
  },

  getApiKey: () => apiKey,
}
