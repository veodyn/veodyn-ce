'use client'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CreateWithAiButton } from '@/components/chat/create-with-ai-button'
import type { MockDataSource, SchemaTable } from '@/lib/mock-data'
import { AiPromptBar } from './ai-prompt-bar'
import { aiDatasetFromSchema, sqlGenerationBlockedReason } from './query-ai-model'

export type AuthoringMode = 'visual' | 'pro'

interface QueryAuthoringModeTabsProps {
  mode: AuthoringMode
  onModeChange: (mode: AuthoringMode) => void
  onRequestPro: () => void
  isDirty?: boolean
}

export function QueryAuthoringModeTabs({
  mode,
  onModeChange,
  onRequestPro,
  isDirty = false,
}: QueryAuthoringModeTabsProps) {
  function handleTabChange(next: string) {
    if (next === 'pro' && mode === 'visual') {
      onRequestPro()
      return
    }
    onModeChange(next === 'visual' ? 'visual' : 'pro')
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
      <Tabs value={mode} onValueChange={handleTabChange}>
        <TabsList aria-label="Authoring mode">
          <TabsTrigger value="visual">Visual</TabsTrigger>
          <TabsTrigger value="pro">SQL Editor</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="ml-auto">
        <CreateWithAiButton kind="query" isDirty={isDirty} />
      </div>
    </div>
  )
}

interface QueryAiPromptBarProps {
  schema: SchemaTable[]
  currentSql: string
  onGenerated: (sql: string) => void
  dataSource: MockDataSource | null
}

export function QueryAiPromptBar({
  schema,
  currentSql,
  onGenerated,
  dataSource,
}: QueryAiPromptBarProps) {
  const dataset = aiDatasetFromSchema(schema, currentSql)
  return (
    <AiPromptBar
      dataset={dataset}
      currentSql={currentSql}
      onGenerated={onGenerated}
      blockedReason={sqlGenerationBlockedReason(dataSource, dataset, schema)}
    />
  )
}
