'use client'

import { useEffect } from 'react'
import { forwardBoundaryError } from '@/lib/observability/errorForwarding'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    forwardBoundaryError(error, {
      route: typeof window === 'undefined' ? '' : window.location.pathname,
      digest: error.digest,
    })
  }, [error])

  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem', textAlign: 'center' }}>
        <h2>Something went wrong</h2>
        <p>The application could not start. The problem has been reported.</p>
        {error.digest !== undefined && (
          <p style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
            Reference: {error.digest}
          </p>
        )}
        {/* eslint-disable-next-line no-restricted-syntax */}
        <button type="button" onClick={reset} style={{ marginTop: '1rem', padding: '0.5rem 1rem' }}>
          Try again
        </button>
      </body>
    </html>
  )
}
