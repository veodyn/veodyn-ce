import type { Direction } from '../types/metric'

export function thresholdOrderError(
  direction: Direction,
  atRisk: number | null,
  breached: number | null
): string | null {
  if (atRisk === null || breached === null) return null
  if (direction === 'higher-is-better') {
    return atRisk > breached
      ? null
      : 'For higher is better, the at risk threshold must be above the breached threshold.'
  }
  return atRisk < breached
    ? null
    : 'For lower is better, the at risk threshold must be below the breached threshold.'
}
