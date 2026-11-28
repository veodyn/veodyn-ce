'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/auth-store'

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isLoading = useAuthStore((s) => s.isLoading)
  const loadSession = useAuthStore((s) => s.loadSession)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isAuthenticated && isLoading) {
      loadSession()
    }
  }, [isAuthenticated, isLoading, loadSession])

  useEffect(() => {
    if (isLoading || isAuthenticated) return
    const query = typeof window === 'undefined' ? '' : window.location.search
    router.replace(`/login?next=${encodeURIComponent(pathname + query)}`)
  }, [isAuthenticated, isLoading, pathname, router])

  if (isLoading) {
    return <SessionInterstitial label="Loading session" />
  }

  if (!isAuthenticated) {
    return <SessionInterstitial label="Redirecting to sign in" />
  }

  return <>{children}</>
}

function SessionInterstitial({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen bg-background" role="status" aria-label={label}>
      <div
        aria-hidden="true"
        className="w-60 shrink-0 space-y-3 border-r bg-card p-4 motion-safe:animate-pulse"
      >
        <div className="mb-6 h-6 w-28 rounded bg-muted" />
        {[36, 28, 32, 24, 30, 26, 34, 22].map((w, i) => (
          <div key={i} className="h-4 rounded bg-muted/60" style={{ width: `${w * 4}px` }} />
        ))}
      </div>
      <div aria-hidden="true" className="min-w-0 flex-1 p-8 motion-safe:animate-pulse">
        <div className="mb-6 space-y-2">
          <div className="h-7 w-48 rounded bg-muted" />
          <div className="h-4 w-72 rounded bg-muted/60" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-4 w-full rounded bg-muted/60" />
          ))}
        </div>
      </div>
    </div>
  )
}
