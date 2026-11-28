import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import './globals.css'
import { Providers } from './providers'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { config } from '@/lib/config'
import { toClientConfig } from '@/lib/config-schema'
import { env } from '@/lib/env'
import { appFontClassName, fontStyleFromConfig } from '@/lib/font-registry'
import { telemetryClientConfig } from '@/lib/observability/serverConfig'
import { readServerSession } from '@/lib/server-session'
import { themeInitScript } from '@/lib/theme-preference'
import { themeStyle } from '@/lib/theme-style'

export const dynamic = 'force-dynamic'

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F5F0' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0E14' },
  ],
}

export function generateMetadata(): Metadata {
  return {
    title: config.brand.name,
    description: config.home.tagline,
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const initialSession = await readServerSession()

  const nonce = (await headers()).get('x-nonce') ?? undefined

  return (
    <html
      lang="en"
      className={appFontClassName}
      style={fontStyleFromConfig(config.theme.fonts)}
      suppressHydrationWarning
    >
      <body className="antialiased font-sans">
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeInitScript() }}
        />
        <style dangerouslySetInnerHTML={{ __html: themeStyle(config) }} />
        <Providers
          config={toClientConfig(config, { googleMapsKey: env.VEODYN_MAPS__GOOGLE__KEY })}
          telemetry={telemetryClientConfig()}
          initialSession={initialSession}
        >
          <AuthenticatedLayout>{children}</AuthenticatedLayout>
        </Providers>
      </body>
    </html>
  )
}
