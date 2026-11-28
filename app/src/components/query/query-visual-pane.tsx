'use client'

import { useId, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { useCatalog } from '@/hooks/use-catalog'
import type { MockDataSource } from '@/lib/mock-data'
import type { AdhocViz } from '@/lib/viz-choices'
import { FieldSelect } from './visual-builder-controls'
import { VisualBuilder } from './visual-builder'
import type { VisualDraft } from './visual-builder-model'

interface QueryVisualPaneProps {
  datasetId: string | null
  onDatasetIdChange: (datasetId: string) => void
  dataSources: MockDataSource[]
  dataSourceId: number
  onDataSourceIdChange: (id: number) => void
  onCompile: (sql: string, viz: AdhocViz) => void
  onSwitchToPro: (sql: string) => void
  onSave?: (sql: string) => void
  isSaving?: boolean
  draft?: VisualDraft
  onDraftChange?: (next: VisualDraft) => void
  onCompiledSqlChange?: (sql: string | null) => void
}

function PaneField({
  id,
  label,
  hint,
  children,
}: {
  id: string
  label: string
  hint?: string | null
  children: ReactNode
}) {
  return (
    <div className="w-full max-w-xs space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint != null && <p className="text-pretty text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function QueryVisualPane({
  datasetId,
  onDatasetIdChange,
  dataSources,
  dataSourceId,
  onDataSourceIdChange,
  onCompile,
  onSwitchToPro,
  onSave,
  isSaving,
  draft,
  onDraftChange,
  onCompiledSqlChange,
}: QueryVisualPaneProps) {
  const { data: datasets, isLoading } = useCatalog()
  const dataSourceFieldId = useId()
  const datasetFieldId = useId()

  const options = (datasets ?? []).map((dataset) => ({
    label: dataset.name,
    value: dataset.id,
  }))
  const selected = datasetId ?? options[0]?.value ?? null

  const current = dataSources.find((source) => source.id === dataSourceId) ?? null
  const runnableHere = current == null || current.syntax === 'sql'
  const sourceOptions = dataSources
    .filter((source) => source.syntax === 'sql' || source.id === dataSourceId)
    .map((source) => ({ label: source.name, value: String(source.id) }))
  const runBlockedReason = runnableHere
    ? null
    : `${current.name} takes ${current.syntax}, not SQL, so Run is off here.`
  const sourceHint = runnableHere ? null : `Takes ${current.syntax}, not SQL. Run is off.`

  if (isLoading) return <SkeletonCard />

  return (
    <div className="space-y-3 overflow-y-auto border-b p-3">
      <div className="flex flex-wrap gap-3">
        <PaneField id={dataSourceFieldId} label="Data source" hint={sourceHint}>
          <FieldSelect
            id={dataSourceFieldId}
            label="Data source"
            value={current ? String(dataSourceId) : ''}
            options={sourceOptions}
            disabled={sourceOptions.length === 0}
            onChange={(next) => onDataSourceIdChange(Number(next))}
          />
        </PaneField>
        <PaneField id={datasetFieldId} label="Dataset">
          <FieldSelect
            id={datasetFieldId}
            label="Dataset"
            value={selected ?? ''}
            options={options}
            disabled={options.length === 0}
            onChange={onDatasetIdChange}
          />
        </PaneField>
      </div>
      {selected != null ? (
        <VisualBuilder
          key={selected}
          datasetId={selected}
          onCompile={onCompile}
          onSwitchToPro={onSwitchToPro}
          onSave={onSave}
          isSaving={isSaving}
          draft={draft}
          onDraftChange={onDraftChange}
          runBlockedReason={runBlockedReason}
          onCompiledSqlChange={onCompiledSqlChange}
        />
      ) : (
        <NoData message="The catalog has no datasets to build over. Continue in the SQL editor to write the query by hand." />
      )}
    </div>
  )
}
