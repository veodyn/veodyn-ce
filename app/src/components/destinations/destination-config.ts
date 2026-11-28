import type { FormField } from '@/components/forms/dynamic-form'

export function configOptions(
  fields: FormField[],
  values: Record<string, unknown>
): Record<string, unknown> {
  const options: Record<string, unknown> = {}
  for (const field of fields) {
    const value = values[field.name] ?? field.default
    if (value === undefined || value === null) continue
    if (field.type === 'number' && value === '') continue
    options[field.name] = value
  }
  for (const [key, value] of Object.entries(values)) {
    if (!(key in options) && value !== undefined) options[key] = value
  }
  return options
}

function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true
  return typeof value === 'string' && value.trim() === ''
}

export function missingRequiredFields(
  fields: FormField[],
  options: Record<string, unknown>
): FormField[] {
  return fields.filter((field) => field.required && isBlank(options[field.name]))
}

export function missingRequiredMessage(
  fields: FormField[],
  options: Record<string, unknown>
): string | null {
  const missing = missingRequiredFields(fields, options)
  if (missing.length === 0) return null
  return `Fill in the required ${missing.length === 1 ? 'field' : 'fields'}: ${missing
    .map((field) => field.title)
    .join(', ')}.`
}
