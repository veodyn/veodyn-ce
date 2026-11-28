export interface RedashSeriesOptions {
  name?: string
  type?: 'line' | 'area' | 'column' | 'bar' | 'pie' | 'scatter'
  color?: string
  yAxis?: 0 | 1
  curve?: 'linear' | 'monotone' | 'step' | 'natural'
}

export interface RedashAxisOptions {
  type?: 'linear' | 'logarithmic'
  opposite?: boolean
  rangeMin?: number
  rangeMax?: number
}

export interface RedashReferenceLine {
  value: number
  label?: string
  color?: string
  axis?: 'x' | 'y'
}

export const REDASH_GLOBAL_SERIES_TYPES = [
  'line',
  'bar',
  'area',
  'pie',
  'scatter',
  'column',
  'bubble',
  'box',
  'heatmap',
] as const

export interface RedashChartOptions {
  globalSeriesType?: (typeof REDASH_GLOBAL_SERIES_TYPES)[number]
  columnMapping?: Record<string, 'x' | 'y' | 'yRight' | 'series' | 'size'>
  seriesOptions?: Record<string, RedashSeriesOptions>
  yAxis?: RedashAxisOptions[]
  xAxis?: { type?: 'datetime' | 'category' | 'linear' }
  series?: { stacking?: 'stack' | 'percent' | 'disabled' }
  stacking?: 'stack' | 'disabled'
  swappedAxes?: boolean
  reverseX?: boolean
  showDataLabels?: boolean
  donut?: boolean
  lineStyle?: 'linear' | 'monotone' | 'step' | 'natural'
  referenceLines?: RedashReferenceLine[]
  legend?: { enabled?: boolean }
  showLegend?: boolean
  indexed?: boolean
}

export interface RedashCounterOptions {
  counterColName?: string
  counterLabel?: string
  rowNumber?: number
  targetRowNumber?: number
  targetColName?: string
  stringPrefix?: string
  stringSuffix?: string
  stringDecimal?: number
  countRow?: boolean
}

export interface RedashTableColumnOptions {
  name: string
  visible?: boolean
  order?: number
  title?: string
  type?: string
  displayAs?: 'text' | 'number' | 'datetime' | 'boolean' | 'link' | 'image'
  linkUrlTemplate?: string
  linkTextTemplate?: string
  linkTitleTemplate?: string
  linkOpenInNewTab?: boolean
  imageUrlTemplate?: string
  imageTitleTemplate?: string
  imageWidth?: string
  imageHeight?: string
}

export interface RedashTableOptions {
  columns?: RedashTableColumnOptions[]
}

export interface RedashHeatmapOptions {
  columnMapping?: Record<string, 'x' | 'y' | 'value'>
  aggregation?: 'count' | 'sum' | 'avg' | 'min' | 'max'
  showValues?: 'auto' | 'always' | 'never'
  clipOutliers?: boolean
  sortRows?: 'none' | 'total' | 'peak'
}

export interface RedashBoxPlotOptions {
  columnMapping?: Record<string, 'category' | 'value'>
}

export interface RedashSankeyOptions {
  columnMapping?: Record<string, 'source' | 'target' | 'value'>
}

export interface RedashChoroplethOptions {
  mapType?: string
  keyColumn?: string
  targetField?: string
  valueColumn?: string
  boundarySource?: 'map' | 'column'
  geometryColumn?: string
}

export interface RedashCohortOptions {
  dateColumn?: string
  stageColumn?: string
  totalColumn?: string
  valueColumn?: string
  timeInterval?: 'daily' | 'weekly' | 'monthly'
  mode?: 'simple' | 'diagonal'
}

export interface RedashSunburstOptions {
  valueColumn?: string
}

export interface RedashWordCloudOptions {
  column?: string
  frequenciesColumn?: string
  wordLengthLimit?: { min?: number; max?: number }
  wordCountLimit?: { min?: number; max?: number }
}

export interface RedashMapOptions {
  latColName?: string
  lonColName?: string
  classify?: string
  tooltip?: { enabled?: boolean; template?: string }
  popup?: { enabled?: boolean; template?: string }
}

export interface RedashKpiHistoryOptions {
  timeColumn?: string
  valueColumn?: string
  unit?: string
  target?: { value?: number; direction?: 'higher-is-better' | 'lower-is-better' }
  thresholds?: { atRisk?: number; breached?: number }
}
