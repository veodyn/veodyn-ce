'use client'

import { useMemo } from 'react'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'
import { FILLABLE_PANEL_HEIGHT } from '../../lib/chart-marks'
import type { RedashKpiHistoryOptions } from '../../services/redash/visualization-options'
import { KpiHistoryChart } from './kpi-history-chart'
import {
  kpiHistoryReadings,
  kpiHistoryTarget,
  kpiHistoryThresholds,
} from './kpi-history-model'

interface KpiHistoryRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

export function KpiHistoryRenderer({ visualization, data }: KpiHistoryRendererProps) {
  const stored = visualization.options
  const options = useMemo(() => (stored ?? {}) as RedashKpiHistoryOptions, [stored])
  const readings = useMemo(() => kpiHistoryReadings(options, data), [options, data])

  if (readings.length === 0) {
    return (
      <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">
        No readings to draw. This visualization needs a timestamp column and a numeric value
        column.
      </div>
    )
  }

  return (
    <div className="p-4" style={{ height: FILLABLE_PANEL_HEIGHT }}>
      <KpiHistoryChart
        history={readings}
        unit={options.unit}
        target={kpiHistoryTarget(options)}
        thresholds={kpiHistoryThresholds(options)}
      />
    </div>
  )
}
