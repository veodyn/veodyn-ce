import { notFound } from 'next/navigation'
import { config } from '@/lib/config'
import { QuerySnippetsPage } from './query-snippets-page'

export default function Page() {
  if (!config.features.query_snippets) notFound()
  return <QuerySnippetsPage />
}
