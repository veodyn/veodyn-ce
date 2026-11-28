export function toLocalLink(redashLink: string): string {
  try {
    const url = new URL(redashLink)
    if (url.pathname.startsWith('/invite/') || url.pathname.startsWith('/reset/')) {
      return window.location.origin + url.pathname
    }
  } catch {
  }
  return redashLink
}
