import { Newsreader, Geist, Geist_Mono } from 'next/font/google'
import type { CSSProperties } from 'react'
import { fontStyleFrom } from '@/lib/fonts'
import type { ClientConfig } from '@/lib/config-schema'

const newsreader = Newsreader({
  subsets: ['latin'],
  variable: '--font-newsreader',
  display: 'swap',
})
const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
})
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const FONT_REGISTRY: Record<string, { variable: string }> = {
  Newsreader: { variable: '--font-newsreader' },
  Geist: { variable: '--font-geist' },
  'Geist Mono': { variable: '--font-geist-mono' },
}

export const appFontClassName = [
  newsreader.variable,
  geist.variable,
  geistMono.variable,
].join(' ')

export function fontStyleFromConfig(
  fonts: ClientConfig['theme']['fonts']
): CSSProperties {
  return fontStyleFrom(
    { display: fonts.display, ui: fonts.ui, mono: fonts.mono },
    FONT_REGISTRY
  )
}
