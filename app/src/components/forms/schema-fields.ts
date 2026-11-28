import { jsonFieldError, type FormField } from './dynamic-form'

export interface RedashConfigSchema {
  properties?: Record<string, { type?: string; title?: string; default?: unknown; description?: string }>
  required?: string[]
  clearable?: string[]
  secret?: string[]
  order?: string[]
}

function looksLikeJsonField(title: string): boolean {
  return /\(json\b/i.test(title)
}

function fieldType(name: string, declared: string | undefined, title: string, secret: string[]): string {
  if (declared === 'boolean') return 'boolean'
  if (declared === 'number') return 'number'
  if (secret.includes(name)) return 'password'
  if (looksLikeJsonField(title)) return 'json'
  return 'string'
}

export function schemaFields(schema: RedashConfigSchema | undefined): FormField[] {
  if (!schema?.properties) return []

  const required = schema.required ?? []
  const secret = schema.secret ?? []
  const fields = Object.entries(schema.properties).map(([name, prop]) => {
    const title = prop.title || name
    return {
      name,
      title,
      type: fieldType(name, prop.type, title, secret),
      default: prop.default,
      required: required.includes(name),
      description: prop.description,
    }
  })

  const order = schema.order
  if (!order?.length) return fields
  const rank = (name: string) => (order.indexOf(name) === -1 ? order.length : order.indexOf(name))
  return fields.sort((a, b) => rank(a.name) - rank(b.name))
}

export function invalidJsonMessage(fields: FormField[], values: Record<string, unknown>): string | null {
  const invalid = fields.filter(
    (field) => field.type === 'json' && jsonFieldError(values[field.name] ?? field.default, field.name) !== null
  )
  if (invalid.length === 0) return null
  return `Fix the invalid JSON in the ${invalid.length === 1 ? 'field' : 'fields'}: ${invalid
    .map((field) => field.title)
    .join(', ')}.`
}
