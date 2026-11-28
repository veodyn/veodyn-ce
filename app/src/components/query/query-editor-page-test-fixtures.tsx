import type { RenderResult } from '@testing-library/react'
import { ConfigProvider } from '@/components/config/config-provider'
import { NEUTRAL_CONFIG, toClientConfig, type ClientConfig } from '@/lib/config-schema'
import { renderWithProviders } from '@/test/utils'
import { QueryEditorPage } from './query-editor-page'

export function clientConfig(aiEnabled: boolean, queryDrafts = false): ClientConfig {
  const neutral = toClientConfig(NEUTRAL_CONFIG)
  return {
    ...neutral,
    ai: { enabled: aiEnabled },
    features: { ...neutral.features, query_drafts: queryDrafts },
  }
}

export function renderQueryEditorPage({
  aiEnabled,
  queryId,
  queryDrafts = false,
}: {
  aiEnabled: boolean
  queryId?: number
  queryDrafts?: boolean
}): RenderResult {
  return renderWithProviders(
    <ConfigProvider value={clientConfig(aiEnabled, queryDrafts)}>
      <QueryEditorPage queryId={queryId} />
    </ConfigProvider>
  )
}
