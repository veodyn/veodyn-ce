import { NextResponse, type NextRequest } from 'next/server'
import { isAnonymousPath, isEmbeddablePath } from '@/features/anonymous-routes'
import { landingRedirect } from '@/lib/landing-path'

const CONFIGURED = !!process.env.NEXT_PUBLIC_REDASH_URL

const SESSION_COOKIE = 'session'

export const PUBLIC_ROUTE_HEADER = 'x-veodyn-public-route'

const IS_PROD = process.env.NODE_ENV === 'production'

const GOOGLE_MAPS_ORIGINS = ['https://maps.googleapis.com', 'https://*.googleapis.com', 'https://*.gstatic.com']

function mapOrigins(): string[] {
  const origins = new Set([
    'https://basemaps.cartocdn.com',
    'https://*.basemaps.cartocdn.com',
    ...GOOGLE_MAPS_ORIGINS,
  ])
  const configured = process.env.VEODYN_MAP__TILE_URL ?? 'https://demotiles.maplibre.org/style.json'
  try {
    origins.add(new URL(configured).origin)
  } catch {
  }
  return [...origins]
}

function contentSecurityPolicy(nonce: string, pathname: string): string {
  const map = mapOrigins()
  const connect = ["'self'", process.env.POSTHOG_HOST, ...map].filter(Boolean)

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${IS_PROD ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'img-src \'self\' data: blob: https:',
    "font-src 'self' https://fonts.gstatic.com",
    `connect-src ${connect.join(' ')}${IS_PROD ? '' : ' ws: wss:'}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${isEmbeddablePath(pathname) ? '*' : "'none'"}`,
    ...(IS_PROD ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
}

function newNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  const nonce = newNonce()
  const csp = contentSecurityPolicy(nonce, pathname)

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('content-security-policy', csp)

  const withCsp = (response: NextResponse) => {
    response.headers.set('Content-Security-Policy', csp)
    return response
  }
  const proceed = () => withCsp(NextResponse.next({ request: { headers: requestHeaders } }))

  const landing = landingRedirect(pathname)
  if (landing) {
    const url = request.nextUrl.clone()
    url.pathname = landing
    return withCsp(NextResponse.redirect(url))
  }

  if (!CONFIGURED) return proceed()

  if (isAnonymousPath(pathname)) {
    requestHeaders.set(PUBLIC_ROUTE_HEADER, '1')
    return proceed()
  }
  if (request.cookies.has(SESSION_COOKIE)) return proceed()

  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('next', pathname + search)
  return withCsp(NextResponse.redirect(url))
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|geojson|tgz)$).*)'],
}
