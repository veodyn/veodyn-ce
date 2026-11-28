export function choroplethTooltipText(properties: Record<string, unknown> | null | undefined): string {
  if (!properties) return ''
  const key = properties.__key
  const value = properties.__value
  const label = key == null || key === '' ? '' : String(key)
  const shown = value == null || value === '' ? '' : String(value)

  if (label && shown) return `${label}: ${shown}`
  if (label) return `${label}: no value`
  return shown
}
