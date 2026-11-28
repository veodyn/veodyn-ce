export type OptionRule =
  | 'string'
  | 'number'
  | 'boolean'
  | { stringMap: true }
  | { object: Record<string, OptionRule> }
  | { objectMap: Record<string, OptionRule> }
  | { array: OptionRule }

export type OptionSchema = Record<string, OptionRule>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function survivors<T>(out: T, sourceSize: number, keptSize: number): T | undefined {
  return sourceSize > 0 && keptSize === 0 ? undefined : out
}

function sanitizeValue(rule: OptionRule, value: unknown): unknown {
  if (rule === 'string') return typeof value === 'string' ? value : undefined
  if (rule === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : undefined
  if (rule === 'boolean') return typeof value === 'boolean' ? value : undefined

  if ('stringMap' in rule) {
    if (!isRecord(value)) return undefined
    const out: Record<string, string> = {}
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === 'string') out[key] = entry
    }
    return survivors(out, Object.keys(value).length, Object.keys(out).length)
  }

  if ('array' in rule) {
    if (!Array.isArray(value)) return undefined
    const out = value
      .map((entry) => sanitizeValue(rule.array, entry))
      .filter((entry) => entry !== undefined)
    return survivors(out, value.length, out.length)
  }

  if ('objectMap' in rule) {
    if (!isRecord(value)) return undefined
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) {
      const sanitized = sanitizeFields(rule.objectMap, entry)
      if (sanitized) out[key] = sanitized
    }
    return survivors(out, Object.keys(value).length, Object.keys(out).length)
  }

  return sanitizeFields(rule.object, value)
}

function sanitizeFields(fields: OptionSchema, value: unknown): Record<string, unknown> | undefined {
  if (!isRecord(value)) return undefined
  const out: Record<string, unknown> = {}
  for (const [key, rule] of Object.entries(fields)) {
    if (!(key in value)) continue
    const sanitized = sanitizeValue(rule, value[key])
    if (sanitized !== undefined) out[key] = sanitized
  }
  return out
}

export function sanitizeOptions(schema: OptionSchema, options: unknown): Record<string, unknown> {
  return sanitizeFields(schema, options) ?? {}
}
