import { captureException, currentRoute } from './capture'

export function forwardBoundaryError(
  error: unknown,
  ctx: { route?: string; digest?: string },
): void {
  captureException(error, { route: ctx.route ?? '', digest: ctx.digest ?? '' })
}

export function installGlobalHandlers(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onRejection = (e: PromiseRejectionEvent): void => {
    captureException(e.reason, { route: currentRoute(), kind: 'unhandledrejection' })
  }
  const onError = (e: ErrorEvent): void => {
    captureException(e.error ?? e.message, { route: currentRoute(), kind: 'window.error' })
  }
  window.addEventListener('unhandledrejection', onRejection)
  window.addEventListener('error', onError)
  return () => {
    window.removeEventListener('unhandledrejection', onRejection)
    window.removeEventListener('error', onError)
  }
}
