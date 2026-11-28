import type { Metadata } from 'next'

const TITLE = 'Shared visualization'
const DESCRIPTION = 'A visualization shared through an unlisted link.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: { title: TITLE, description: DESCRIPTION, type: 'article' },
  twitter: { card: 'summary', title: TITLE, description: DESCRIPTION },
}

export default function PublicEmbedLayout({ children }: { children: React.ReactNode }) {
  return children
}
