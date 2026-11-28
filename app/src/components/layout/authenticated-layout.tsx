'use client'

import { usePathname } from 'next/navigation'
import { SessionProvider } from '@/components/auth/session-provider'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { ThemeProvider } from '@/components/theme/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { OfflineBanner } from '@/components/shared/offline-banner'
import { CommandPaletteProvider } from '@/components/search/command-palette-provider'
import { forcedTheme } from '@/lib/theme-preference'
import { featureRouteFor } from '@/features'
import { isAnonymousPath } from '@/features/anonymous-routes'

export function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  const featureRoute = featureRouteFor(pathname)

  const forced = forcedTheme(pathname) ?? undefined

  if (isAnonymousPath(pathname)) {
    return (
      <ThemeProvider force={forced}>
        <main className="min-h-screen">
          {children}
          <Toaster />
        </main>
      </ThemeProvider>
    )
  }

  if (featureRoute?.bareChrome) {
    return (
      <ThemeProvider force={forced}>
        <SessionProvider>
          <main className="min-h-screen bg-background text-foreground">{children}</main>
          <Toaster />
        </SessionProvider>
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider force={forced}>
      <SessionProvider>
        <OfflineBanner />
        <CommandPaletteProvider />
        <div className="flex min-h-screen bg-background text-foreground">
          <AppSidebar />
          <div className="flex min-w-0 flex-1 flex-col mt-14 md:mt-0">
            <main className="flex-1">{children}</main>
          </div>
        </div>
        <Toaster />
      </SessionProvider>
    </ThemeProvider>
  )
}
