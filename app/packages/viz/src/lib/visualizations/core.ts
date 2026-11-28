import {
  BarChart3, BoxSelect, Cloud, GitBranch, Globe, Grid3x3, Hash, Info,
  LayoutGrid, MapPin, PieChart, Table2, Workflow,
} from 'lucide-react'
import { chartShapeProblems } from '../../components/visualizations/chart/chart-shape'
import { inferChartColumnMapping } from '../../components/visualizations/chart/resolve-config'
import type { RedashChartOptions } from '../../services/redash/visualization-options'
import {
  AreaThumbnail, BarThumbnail, BoxPlotThumbnail, CounterThumbnail, DetailsThumbnail,
  FunnelThumbnail, HeatmapThumbnail, LineThumbnail, MapThumbnail, PieThumbnail,
  PivotThumbnail, SankeyThumbnail, ScatterThumbnail, TableThumbnail,
} from '../../components/visualizations/viz-thumbnails'
import { inferHeatmapColumnMapping } from '../../components/visualizations/heatmap-column-mapping'
import { mapCoordinateOptions } from '../../components/visualizations/map-column-mapping'
import {
  BoxPlotRenderer, ChartRenderer, 
  ChoroplethRenderer, CohortRenderer, CounterRenderer,
  DetailsRenderer, FunnelRenderer, 
  HeatmapRenderer, MapRenderer, PivotRenderer, 
  SankeyRenderer, SunburstRenderer, TableRenderer,
  WordCloudRenderer,
} from './lazy-components'
import { CORE_PUBLIC_OPTIONS, NAMED_COLUMNS } from './core-options'
import { KPI_HISTORY_VISUALIZATION } from './kpi-history'
import { PLUGIN_API_VERSION, type VisualizationPlugin } from './plugin'
import { registerVisualization } from './registry'
import { missingMappedColumns, missingNamedColumns } from './validate-columns'

const V = PLUGIN_API_VERSION

export const CORE_VISUALIZATIONS: VisualizationPlugin[] = [
  {
    apiVersion: V,
    type: 'TABLE',
    displayName: 'Table',
    icon: Table2,
    defaultOptions: {},
    publicOptions: CORE_PUBLIC_OPTIONS.TABLE,
    Renderer: TableRenderer,
    choices: [{ id: 'table', label: 'Table', options: {}, Thumbnail: TableThumbnail }],
  },
  {
    apiVersion: V,
    type: 'CHART',
    displayName: 'Chart',
    icon: BarChart3,
    defaultOptions: { globalSeriesType: 'line', columnMapping: {} },
    publicOptions: CORE_PUBLIC_OPTIONS.CHART,
    Renderer: ChartRenderer,
    validate: (options, data) => [
      ...missingMappedColumns(options, data),
      ...chartShapeProblems(options as RedashChartOptions),
    ],
    inferOptions(defaults, data) {
      const mapping = defaults.columnMapping as Record<string, string> | undefined
      if (mapping != null && Object.keys(mapping).length > 0) return defaults
      const inferred = inferChartColumnMapping(data)
      if (Object.keys(inferred).length === 0) return defaults
      return { ...defaults, columnMapping: inferred }
    },
    choices: [
      { id: 'chart-line', label: 'Line', options: { globalSeriesType: 'line' }, Thumbnail: LineThumbnail },
      { id: 'chart-bar', label: 'Bar', options: { globalSeriesType: 'bar' }, Thumbnail: BarThumbnail },
      { id: 'chart-area', label: 'Area', options: { globalSeriesType: 'area' }, Thumbnail: AreaThumbnail },
      { id: 'chart-pie', label: 'Pie', options: { globalSeriesType: 'pie' }, Thumbnail: PieThumbnail },
      { id: 'chart-scatter', label: 'Scatter', options: { globalSeriesType: 'scatter' }, Thumbnail: ScatterThumbnail },
    ],
  },
  {
    apiVersion: V,
    type: 'COUNTER',
    displayName: 'Counter',
    icon: Hash,
    defaultOptions: { counterColName: '', counterLabel: '', rowNumber: 1 },
    publicOptions: CORE_PUBLIC_OPTIONS.COUNTER,
    Renderer: CounterRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.COUNTER, data),
    choices: [{ id: 'counter', label: 'Counter', options: {}, Thumbnail: CounterThumbnail }],
  },
  {
    apiVersion: V,
    type: 'PIVOT',
    displayName: 'Pivot Table',
    icon: Table2,
    defaultOptions: { rowField: '', colField: '', valueField: '', aggregation: 'sum' },
    publicOptions: CORE_PUBLIC_OPTIONS.PIVOT,
    Renderer: PivotRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.PIVOT, data),
    choices: [{ id: 'pivot', label: 'Pivot', options: {}, Thumbnail: PivotThumbnail }],
  },
  {
    apiVersion: V,
    type: 'FUNNEL',
    displayName: 'Funnel',
    icon: GitBranch,
    defaultOptions: { stepColumn: '', valueColumn: '', sortOrder: 'desc' },
    publicOptions: CORE_PUBLIC_OPTIONS.FUNNEL,
    Renderer: FunnelRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.FUNNEL, data),
    choices: [{ id: 'funnel', label: 'Funnel', options: {}, Thumbnail: FunnelThumbnail }],
  },
  {
    apiVersion: V,
    type: 'DETAILS',
    displayName: 'Details',
    icon: Info,
    defaultOptions: { columns: [] },
    publicOptions: CORE_PUBLIC_OPTIONS.DETAILS,
    Renderer: DetailsRenderer,
    choices: [{ id: 'details', label: 'Details', options: {}, Thumbnail: DetailsThumbnail }],
  },
  {
    apiVersion: V,
    type: 'MAP',
    displayName: 'Map (Markers)',
    icon: MapPin,
    defaultOptions: { latColName: 'lat', lonColName: 'lon', popup: { enabled: true } },
    publicOptions: CORE_PUBLIC_OPTIONS.MAP,
    Renderer: MapRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.MAP, data),
    inferOptions: mapCoordinateOptions,
    choices: [{ id: 'map', label: 'Map', options: {}, Thumbnail: MapThumbnail }],
  },
  {
    apiVersion: V,
    type: 'HEATMAP',
    displayName: 'Heatmap',
    icon: Grid3x3,
    defaultOptions: { columnMapping: {} },
    publicOptions: CORE_PUBLIC_OPTIONS.HEATMAP,
    Renderer: HeatmapRenderer,
    validate: (options, data) => missingMappedColumns(options, data),
    inferOptions(defaults, data) {
      const mapping = defaults.columnMapping as Record<string, string> | undefined
      if (mapping != null && Object.keys(mapping).length > 0) return defaults
      const inferred = inferHeatmapColumnMapping(data)
      if (Object.keys(inferred).length === 0) return defaults
      return { ...defaults, columnMapping: inferred }
    },
    choices: [{ id: 'heatmap', label: 'Heatmap', options: {}, Thumbnail: HeatmapThumbnail }],
  },
  {
    apiVersion: V,
    type: 'BOXPLOT',
    displayName: 'Box Plot',
    icon: BoxSelect,
    defaultOptions: { columnMapping: {} },
    publicOptions: CORE_PUBLIC_OPTIONS.BOXPLOT,
    Renderer: BoxPlotRenderer,
    validate: (options, data) => missingMappedColumns(options, data),
    choices: [{ id: 'boxplot', label: 'Box Plot', options: {}, Thumbnail: BoxPlotThumbnail }],
  },
  {
    apiVersion: V,
    type: 'SANKEY',
    displayName: 'Sankey',
    icon: Workflow,
    defaultOptions: { columnMapping: {} },
    publicOptions: CORE_PUBLIC_OPTIONS.SANKEY,
    Renderer: SankeyRenderer,
    validate: (options, data) => missingMappedColumns(options, data),
    choices: [{ id: 'sankey', label: 'Sankey', options: {}, Thumbnail: SankeyThumbnail }],
  },

  {
    apiVersion: V,
    type: 'CHOROPLETH',
    displayName: 'Choropleth',
    icon: Globe,
    defaultOptions: { mapType: 'world-countries', targetField: 'name' },
    publicOptions: CORE_PUBLIC_OPTIONS.CHOROPLETH,
    Renderer: ChoroplethRenderer,
    validate: (options, data) => {
      const problems = missingNamedColumns(options, NAMED_COLUMNS.CHOROPLETH, data)
      if (options.boundarySource === 'column') {
        if (!options.geometryColumn) {
          problems.push(
            'No geometry column is selected, so there is nothing to draw. Pick one under "Geometry Column".'
          )
        }
      } else if (!options.targetField) {
        problems.push(
          'No map property is selected, so no region can match. Pick one under "Matched Against".'
        )
      }
      return problems
    },
  },
  {
    apiVersion: V,
    type: 'COHORT',
    displayName: 'Cohort',
    icon: LayoutGrid,
    defaultOptions: {},
    publicOptions: CORE_PUBLIC_OPTIONS.COHORT,
    Renderer: CohortRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.COHORT, data),
  },
  {
    apiVersion: V,
    type: 'SUNBURST_SEQUENCE',
    displayName: 'Sunburst',
    icon: PieChart,
    defaultOptions: {},
    publicOptions: CORE_PUBLIC_OPTIONS.SUNBURST_SEQUENCE,
    Renderer: SunburstRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.SUNBURST, data),
  },
  {
    apiVersion: V,
    type: 'WORD_CLOUD',
    displayName: 'Word Cloud',
    icon: Cloud,
    defaultOptions: {},
    publicOptions: CORE_PUBLIC_OPTIONS.WORD_CLOUD,
    Renderer: WordCloudRenderer,
    validate: (options, data) => missingNamedColumns(options, NAMED_COLUMNS.WORD_CLOUD, data),
  },

  KPI_HISTORY_VISUALIZATION,
]

for (const plugin of CORE_VISUALIZATIONS) {
  registerVisualization(plugin, 'core')
}
