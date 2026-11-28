import { Target } from 'lucide-react'
import { thresholdOrderError } from '../metric-thresholds'
import {
  kpiHistoryReadings,
  kpiHistoryTarget,
  kpiHistoryThresholds,
} from '../../components/visualizations/kpi-history-model'
import { timeOrderOf } from '../../components/visualizations/kpi-history-summary'
import { KpiHistoryThumbnail } from '../../components/visualizations/viz-thumbnails'
import type { RedashKpiHistoryOptions } from '../../services/redash/visualization-options'
import { KpiHistoryRenderer } from './lazy-components'
import { CORE_PUBLIC_OPTIONS, NAMED_COLUMNS } from './core-options'
import { PLUGIN_API_VERSION, type VisualizationPlugin } from './plugin'
import { missingNamedColumns } from './validate-columns'

const NO_TARGET =
  'Thresholds are set but no target is, so there is no scale to place a status band on. Set a target as well.'
const NO_THRESHOLDS =
  'A target is set but no thresholds are, so the axis is scaled to the readings alone and the target line can fall outside it. Set At Risk and Breached as well.'
const TARGET_WITHOUT_VALUE =
  'The target has a direction but no value, so neither the target line nor the status bands are drawn. Enter a target value.'
const INCOMPLETE_THRESHOLDS =
  'A status band needs both At Risk and Breached as numbers. Set both, or clear both.'
const UNORDERED_ROWS =
  'The rows are not in ascending time order, so the line is drawn in the order the query returned them rather than left to right in time. Order the query by the time column, ascending.'

function started(group: unknown): boolean {
  if (group == null || typeof group !== 'object') return false
  return Object.values(group).some((value) => value !== undefined)
}

function comparisonProblems(options: RedashKpiHistoryOptions): string[] {
  const target = kpiHistoryTarget(options)
  const thresholds = kpiHistoryThresholds(options)
  if (target && thresholds) {
    const order = thresholdOrderError(target.direction, thresholds.atRisk, thresholds.breached)
    return order ? [order] : []
  }
  if (!started(options.target) && !started(options.thresholds)) return []
  const problems: string[] = []
  if (!target) problems.push(started(options.target) ? TARGET_WITHOUT_VALUE : NO_TARGET)
  if (!thresholds) {
    problems.push(started(options.thresholds) ? INCOMPLETE_THRESHOLDS : NO_THRESHOLDS)
  }
  return problems
}

export const KPI_HISTORY_VISUALIZATION: VisualizationPlugin = {
  apiVersion: PLUGIN_API_VERSION,
  type: 'KPI_HISTORY',
  displayName: 'KPI History',
  icon: Target,
  defaultOptions: {},
  publicOptions: CORE_PUBLIC_OPTIONS.KPI_HISTORY,
  Renderer: KpiHistoryRenderer,
  validate: (rawOptions, data) => {
    const options = rawOptions as RedashKpiHistoryOptions
    const problems = missingNamedColumns(rawOptions, NAMED_COLUMNS.KPI_HISTORY, data)
    problems.push(...comparisonProblems(options))
    if (timeOrderOf(kpiHistoryReadings(options, data)) === 'unordered') {
      problems.push(UNORDERED_ROWS)
    }
    return problems
  },
  choices: [
    { id: 'kpi-history', label: 'KPI History', options: {}, Thumbnail: KpiHistoryThumbnail },
  ],
}
