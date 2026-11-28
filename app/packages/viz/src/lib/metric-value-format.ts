export function formatMetricValue(value: number, unit?: string | null): string {
  if (!unit) return value.toLocaleString()
  return unit === '%' ? `${value.toLocaleString()}%` : `${value.toLocaleString()} ${unit}`
}
