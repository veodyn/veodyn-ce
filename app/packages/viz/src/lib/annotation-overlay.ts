import { parseDateValue } from './chart-format'
import type { Annotation } from '../types/annotation'

export interface PlacedAnnotation {
  id: number
  label: string
  x: unknown
  x2: unknown | null
}

export function snapToNearestX(iso: string, xValues: unknown[]): unknown | null {
  const targetEpoch = parseDateValue(iso)
  if (targetEpoch == null) return null

  const parsed = xValues
    .map((x) => ({ x, epoch: parseDateValue(x) }))
    .filter((candidate): candidate is { x: unknown; epoch: number } => candidate.epoch != null)
  if (parsed.length === 0) return null

  const epochs = parsed.map((candidate) => candidate.epoch)
  const minEpoch = Math.min(...epochs)
  const maxEpoch = Math.max(...epochs)
  if (targetEpoch < minEpoch || targetEpoch > maxEpoch) return null

  let nearest = parsed[0]
  let nearestDistance = Math.abs(nearest.epoch - targetEpoch)
  for (const candidate of parsed) {
    const distance = Math.abs(candidate.epoch - targetEpoch)
    if (distance < nearestDistance) {
      nearest = candidate
      nearestDistance = distance
    }
  }
  return nearest.x
}

export function annotationsForWidget(
  annotations: Annotation[],
  widgetId: number,
  xValues: unknown[],
): PlacedAnnotation[] {
  const placed: PlacedAnnotation[] = []
  for (const annotation of annotations) {
    if (annotation.widget_id !== widgetId && annotation.widget_id !== null) continue
    const x = snapToNearestX(annotation.start, xValues)
    if (x == null) continue
    if (annotation.end == null) {
      placed.push({ id: annotation.id, label: annotation.label, x, x2: null })
      continue
    }
    const x2 = snapToNearestX(annotation.end, xValues)
    if (x2 == null) continue
    placed.push({ id: annotation.id, label: annotation.label, x, x2 })
  }
  return placed
}
