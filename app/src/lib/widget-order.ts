import type { MockDashboardWidget } from '@/lib/mock-data'

export function widgetsInReadingOrder(widgets: MockDashboardWidget[]): MockDashboardWidget[] {
  return [...widgets].sort(
    (a, b) =>
      a.options.position.row - b.options.position.row ||
      a.options.position.col - b.options.position.col
  )
}
