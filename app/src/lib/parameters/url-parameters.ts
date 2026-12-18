import type { MockQueryParameter, ParameterValue } from '@/lib/mock-data'

const PARAMETER_PREFIX = 'p_'

function jsonList(raw: string): string[] | null {
  if (!raw.startsWith('[')) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : null
  } catch {
    return null
  }
}

function multiValue(raws: string[]): string[] {
  if (raws.length === 1) return jsonList(raws[0]) ?? raws
  return raws
}

export function parameterValuesFromSearch(
  search: URLSearchParams,
  parameters: MockQueryParameter[]
): Record<string, ParameterValue> {
  const values: Record<string, ParameterValue> = {}
  for (const parameter of parameters) {
    const raws = search.getAll(`${PARAMETER_PREFIX}${parameter.name}`)
    if (raws.length === 0) continue
    values[parameter.name] = parameter.multiValuesOptions ? multiValue(raws) : raws[0]
  }
  return values
}

export function withValues(
  parameters: MockQueryParameter[],
  values: Record<string, ParameterValue>
): MockQueryParameter[] {
  return parameters.map((parameter) =>
    parameter.name in values ? { ...parameter, value: values[parameter.name] } : parameter
  )
}
