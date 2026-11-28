import { redashApi } from '@/services/api-client'
import { pollJob } from './jobs'
import type { RedashExecutionResponse, RedashQueryResult } from './types'

export interface ExecuteOptions {
  parameters?: Record<string, unknown>
  maxAge?: number
  applyAutoLimit?: boolean
  signal?: AbortSignal
  onJob?: (jobId: string) => void
}

async function resolveExecution(
  res: RedashExecutionResponse,
  opts: ExecuteOptions
): Promise<RedashQueryResult> {
  if (res.query_result) return res.query_result
  if (res.job) {
    opts.onJob?.(res.job.id)
    const resultId = await pollJob(res.job.id, opts.signal)
    return getResult(resultId, opts.signal)
  }
  throw new Error('Unexpected response from query execution')
}

export async function executeSavedQuery(
  queryId: number,
  opts: ExecuteOptions = {}
): Promise<RedashQueryResult> {
  const body: Record<string, unknown> = {}
  if (opts.maxAge !== undefined) body.max_age = opts.maxAge
  if (opts.parameters && Object.keys(opts.parameters).length > 0) {
    body.parameters = opts.parameters
  }
  if (opts.applyAutoLimit !== undefined) body.apply_auto_limit = opts.applyAutoLimit

  const res = await redashApi.post<RedashExecutionResponse>(
    `queries/${queryId}/results`,
    body,
    { signal: opts.signal }
  )
  return resolveExecution(res, opts)
}

export async function executeAdhoc(
  dataSourceId: number,
  queryText: string,
  opts: ExecuteOptions = {}
): Promise<RedashQueryResult> {
  const body: Record<string, unknown> = {
    data_source_id: dataSourceId,
    query: queryText,
    max_age: 0,
  }
  if (opts.parameters && Object.keys(opts.parameters).length > 0) {
    body.parameters = opts.parameters
  }
  if (opts.applyAutoLimit !== undefined) body.apply_auto_limit = opts.applyAutoLimit

  const res = await redashApi.post<RedashExecutionResponse>('query_results', body, {
    signal: opts.signal,
  })
  return resolveExecution(res, opts)
}

export async function getResult(
  resultId: number,
  signal?: AbortSignal
): Promise<RedashQueryResult> {
  const res = await redashApi.get<{ query_result: RedashQueryResult }>(
    `query_results/${resultId}`,
    { signal }
  )
  return res.query_result
}

export async function formatQuery(queryText: string): Promise<string> {
  const res = await redashApi.post<{ query: string }>('queries/format', {
    query: queryText,
  })
  return res.query
}
