'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, Code, GitBranch, Loader2, Play, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { useDataset } from '@/hooks/use-catalog'
import { needsJoin } from '@/lib/visual-query'
import { type AdhocViz, adhocVizFor, resolveVizChoice } from '@/lib/viz-choices'
import type { VisualQuerySpec } from '@/types/ai'
import { VisualBuilderFields } from './visual-builder-fields'
import { VisualBuilderVizPicker } from './visual-builder-viz-picker'
import {
  type VisualDraft,
  activeFilters,
  compileSafely,
  datasetTableName,
  emptyVisualDraft,
  parseLimit,
} from './visual-builder-model'

const NOTICE = 'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm'
const AREA_HEADING = 'text-sm font-semibold'

export interface VisualBuilderProps {
  datasetId: string
  onCompile: (sql: string, viz: AdhocViz) => void
  onSwitchToPro: (sql: string) => void
  onSave?: (sql: string) => void
  isSaving?: boolean
  draft?: VisualDraft
  onDraftChange?: (next: VisualDraft) => void
  runBlockedReason?: string | null
  onCompiledSqlChange?: (sql: string | null) => void
}

export function VisualBuilder({
  datasetId,
  onCompile,
  onSwitchToPro,
  onSave,
  isSaving = false,
  draft: controlledDraft,
  onDraftChange,
  runBlockedReason = null,
  onCompiledSqlChange,
}: VisualBuilderProps) {
  const { data: dataset, isLoading } = useDataset(datasetId)
  const dataHeadingId = useId()
  const vizHeadingId = useId()

  const [ownDraft, setOwnDraft] = useState<VisualDraft>(emptyVisualDraft)
  const draft = controlledDraft ?? ownDraft
  const setDraft = onDraftChange ?? setOwnDraft
  const patch = (fields: Partial<VisualDraft>) => setDraft({ ...draft, ...fields })

  const columns = dataset?.schema ?? []
  const spec: VisualQuerySpec = {
    dataset: datasetTableName(datasetId),
    dimensions: draft.dimensions,
    aggregates: draft.aggregates,
    filters: activeFilters(draft.filters),
    sort: draft.sort,
    limit: parseLimit(draft.limit),
    chartType: resolveVizChoice(draft.vizId).type,
  }
  const compiled = compileSafely(spec, columns)
  const joinNeeded = needsJoin(spec)

  const lastCompiled = useRef('')
  useEffect(() => {
    if (compiled.sql != null) lastCompiled.current = compiled.sql
    onCompiledSqlChange?.(compiled.sql ?? (lastCompiled.current || null))
  }, [compiled.sql, onCompiledSqlChange])

  if (isLoading) return <SkeletonCard />
  if (!dataset) return <NoData message="This dataset was not found in the catalog." />

  const hasColumns = columns.length > 0
  const composed = hasColumns && compiled.sql != null
  const runnable = composed && runBlockedReason == null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-balance text-lg">Visual builder</CardTitle>
        <CardDescription className="text-pretty">
          Pick fields over {dataset.name}, then pick how to show them. The query is composed from
          those picks, with no model in the loop.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <section aria-labelledby={dataHeadingId} className="space-y-4">
            <h3 id={dataHeadingId} className={AREA_HEADING}>
              Data
            </h3>
            {hasColumns ? (
              <VisualBuilderFields
                columns={columns}
                dimensions={draft.dimensions}
                aggregates={draft.aggregates}
                filters={draft.filters}
                sort={draft.sort}
                limit={draft.limit}
                onDimensionsChange={(dimensions) => patch({ dimensions })}
                onAggregatesChange={(aggregates) => patch({ aggregates })}
                onFiltersChange={(filters) => patch({ filters })}
                onSortChange={(sort) => patch({ sort })}
                onLimitChange={(limit) => patch({ limit })}
              />
            ) : (
              <NoData message="This dataset has no column metadata, so there is nothing to pick here. Continue in the SQL editor to write the query by hand." />
            )}
          </section>

          <section aria-labelledby={vizHeadingId} className="space-y-4 lg:border-l lg:pl-6">
            <h3 id={vizHeadingId} className={AREA_HEADING}>
              Visualization
            </h3>
            <VisualBuilderVizPicker
              value={resolveVizChoice(draft.vizId).id}
              onChange={(vizId) => patch({ vizId })}
            />
          </section>
        </div>

        {joinNeeded && (
          <p role="alert" className={`${NOTICE} border-border bg-muted text-foreground`}>
            <GitBranch className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            This query needs a cross-dataset join, which the Visual builder does not cover. Continue
            in the SQL editor to write it.
          </p>
        )}
        {!joinNeeded && compiled.error != null && (
          <p
            role="alert"
            className={`${NOTICE} border-destructive/30 bg-destructive/10 text-destructive`}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {compiled.error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!runnable}
            title={runBlockedReason ?? undefined}
            onClick={() => {
              if (compiled.sql != null) onCompile(compiled.sql, adhocVizFor(draft.vizId))
            }}
          >
            <Play aria-hidden="true" />
            Run
          </Button>
          {onSave != null && (
            <Button
              type="button"
              variant="outline"
              disabled={!composed || isSaving}
              onClick={() => {
                if (compiled.sql != null) onSave(compiled.sql)
              }}
            >
              {isSaving ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              Save
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => onSwitchToPro(compiled.sql ?? lastCompiled.current)}
          >
            <Code aria-hidden="true" />
            Open in SQL Editor
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
