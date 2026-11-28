import type { NextRequest } from 'next/server'

export function isTextualContentType(contentType: string): boolean {
  const type = contentType.split(';')[0].trim().toLowerCase()
  if (type === '') return true
  if (type.startsWith('text/')) return true
  if (type.endsWith('+json') || type.endsWith('+xml')) return true
  return ['application/json', 'application/xml', 'application/javascript'].includes(type)
}

export function isPublicPath(path: string[]): boolean {
  const joined = path.join('/')
  return (
    joined === 'ping' ||
    joined === 'session' ||
    joined.startsWith('dashboards/public/') ||
    joined.startsWith('visualizations/public/') ||
    (path.length === 2 && (path[0] === 'invite' || path[0] === 'reset'))
  )
}

export function isKeyedResultsPath(request: NextRequest, path: string[]): boolean {
  return (
    !!request.nextUrl.searchParams.get('api_key') &&
    path[0] === 'queries' &&
    path.length >= 3 &&
    (path[2] === 'results' || path[2].startsWith('results.'))
  )
}

export function safeApiPath(path: string[]): string | null {
  if (path.some((segment) => !segment || segment === '.' || segment === '..')) return null
  return path.map(encodeURIComponent).join('/')
}

export function stripOwnCookies(cookieHeader: string): string {
  return cookieHeader
    .split(';')
    .map((c) => c.trim())
    .filter((c) => !c.startsWith('redash_api_key='))
    .join('; ')
}
