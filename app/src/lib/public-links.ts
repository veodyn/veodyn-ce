export function dashboardPublicPath(token: string): string {
  return `/dashboards/public/${token}`
}

export function embedPublicPath(token: string): string {
  return `/embed/public/${token}`
}

export function queryResultsApiPath(
  queryId: number,
  apiKey: string,
  filetype: 'json' | 'csv'
): string {
  return `/api/node/queries/${queryId}/results.${filetype}?api_key=${encodeURIComponent(apiKey)}`
}

export function publicLinkUrl(path: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${path}`
}

export function shareToken(object: {
  api_key?: string | null
  public_url?: string | null
}): string | null {
  if (object.api_key) return object.api_key
  if (!object.public_url) return null
  let path: string
  try {
    path = new URL(object.public_url, 'http://link.invalid').pathname
  } catch {
    return null
  }
  const segments = path.split('/').filter(Boolean)
  return segments.length > 1 ? segments[segments.length - 1] : null
}
