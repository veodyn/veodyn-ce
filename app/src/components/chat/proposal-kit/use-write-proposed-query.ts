'use client'

import { useCreateQuery } from '@/hooks/use-queries'
import { useArchiveQuery } from '@/hooks/use-query-mutations'
import { useCreateVisualization, useUpdateVisualization } from '@/hooks/use-visualizations'
import { sanitizedVizOptions } from '@/lib/chat/viz-options'
import { USE_REAL_API } from '@/services/redash/config'
import { executeSavedQuery } from '@/services/redash/execution'
import { AppError, ErrorIds } from '@/lib/errorIds'
import { inferredVizOptions } from '@veodyn/viz'
import { DEFAULT_VIZ_ID, resolveVizChoice } from '@/lib/viz-choices'
import type { NewQueryProposal } from '@/types/proposal-kit'
import type { MockQueryParameter } from '@/lib/mock-data'
import { toNativeParameters, type ChatParameterDefinition } from '@/lib/chat/query-parameters'
import type { RedashQueryResult } from '@/services/redash/types'

export interface WrittenQuery {
  queryId: number
  queryName: string
  visualizationId: number | null
  visualization: {
    queryName: string
    type: string
    name: string
    options: Record<string, unknown>
  }
}

function defaultValues(parameters: ChatParameterDefinition[] | undefined): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const parameter of parameters ?? []) {
    if (parameter.value !== undefined && parameter.value !== null && parameter.value !== '') {
      values[parameter.name] = parameter.value
    }
  }
  return values
}

export function useWriteProposedQuery() {
  const createQuery = useCreateQuery()
  const createVisualization = useCreateVisualization()
  const updateVisualization = useUpdateVisualization()
  const archiveQuery = useArchiveQuery()

  async function discard(queryId: number): Promise<void> {
    try {
      await archiveQuery.mutateAsync(queryId)
    } catch {
    }
  }

  async function write(
    proposal: NewQueryProposal & { parameters?: ChatParameterDefinition[] },
    dataSourceId: number,
    options?: {
      tableLabel?: string
      requireColumn?: string
      idempotencyKeys?: { query: string; visualization: string }
      onCreated?: (queryId: number) => void
    }
  ): Promise<WrittenQuery> {
    const query = await createQuery.mutateAsync({
      name: proposal.name,
      description: proposal.description,
      query: proposal.sql,
      data_source_id: dataSourceId,
      ...(proposal.parameters && proposal.parameters.length > 0
        ? { options: { parameters: toNativeParameters(proposal.parameters) as unknown as MockQueryParameter[] } }
        : {}),
      idempotency_key: options?.idempotencyKeys?.query,
    })
    options?.onCreated?.(query.id)
    let result: RedashQueryResult | undefined
    if (USE_REAL_API) {
      try {
        const defaults = defaultValues(proposal.parameters)
        result = await executeSavedQuery(query.id, {
          maxAge: 0,
          ...(Object.keys(defaults).length > 0 ? { parameters: defaults } : {}),
        })
      } catch (cause) {
        if (options?.requireColumn != null) {
          await discard(query.id)
          throw new AppError(
            ErrorIds.AI_WRITTEN_QUERY_UNRUNNABLE,
            'the query would not run, so nothing was created',
            { queryId: query.id, cause }
          )
        }
        result = undefined
      }
      if (options?.requireColumn != null) {
        const columns = result?.data.columns ?? []
        if (!columns.some((column) => column.name === options.requireColumn)) {
          await discard(query.id)
          throw new AppError(
            ErrorIds.AI_WRITTEN_QUERY_COLUMN_MISSING,
            `the query ran but has no column "${options.requireColumn}" (it returns ${
              columns.map((column) => column.name).join(', ') || 'no columns'
            }), so nothing was created`,
            { queryId: query.id }
          )
        }
      }
    }

    const choice = resolveVizChoice(proposal.vizChoiceId)
    const declared = sanitizedVizOptions(choice.type, proposal.vizOptions)
    const authored = { ...choice.options, ...declared }
    const vizOptions = result ? inferredVizOptions(choice.type, authored, result.data) : authored
    const isTable = choice.id === DEFAULT_VIZ_ID
    let visualizationId = query.visualizations?.[0]?.id ?? null
    if (!isTable) {
      const created = await createVisualization.mutateAsync({
        queryId: query.id,
        type: choice.type,
        name: choice.label,
        options: vizOptions,
        idempotencyKey: options?.idempotencyKeys?.visualization,
      })
      visualizationId = created.id
    }
    const tableOptions = isTable && Object.keys(declared).length > 0 ? { ...query.visualizations?.[0]?.options, ...vizOptions } : null
    if (tableOptions && visualizationId !== null) {
      await updateVisualization.mutateAsync({ queryId: query.id, vizId: visualizationId, options: tableOptions })
    }

    return {
      queryId: query.id,
      queryName: query.name,
      visualizationId,
      visualization: {
        queryName: query.name,
        type: isTable ? 'TABLE' : choice.type,
        name: isTable ? (options?.tableLabel ?? query.name) : choice.label,
        options: isTable ? (tableOptions ?? {}) : vizOptions,
      },
    }
  }

  return {
    write,
    isPending: createQuery.isPending || createVisualization.isPending || updateVisualization.isPending,
  }
}
