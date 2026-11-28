import type { OptionSchema } from './option-schema'

export const NAMED_COLUMNS = {
  MAP: [
    { key: 'latColName', label: 'latitude' },
    { key: 'lonColName', label: 'longitude' },
    { key: 'classify', label: 'group by' },
  ],
  COUNTER: [
    { key: 'counterColName', label: 'value' },
    { key: 'targetColName', label: 'target' },
  ],
  PIVOT: [
    { key: 'rowField', label: 'row' },
    { key: 'colField', label: 'column' },
    { key: 'valueField', label: 'value' },
  ],
  FUNNEL: [
    { key: 'stepColumn', label: 'step' },
    { key: 'valueColumn', label: 'value' },
  ],
  CHOROPLETH: [
    { key: 'keyColumn', label: 'key' },
    { key: 'valueColumn', label: 'value' },
    {
      key: 'geometryColumn',
      label: 'geometry',
      appliesTo: (options: Record<string, unknown>) => options.boundarySource === 'column',
    },
  ],
  COHORT: [
    { key: 'dateColumn', label: 'cohort' },
    { key: 'stageColumn', label: 'stage' },
    { key: 'totalColumn', label: 'cohort total' },
    { key: 'valueColumn', label: 'value' },
  ],
  SUNBURST: [{ key: 'valueColumn', label: 'value' }],
  KPI_HISTORY: [
    { key: 'timeColumn', label: 'time' },
    { key: 'valueColumn', label: 'value' },
  ],
  WORD_CLOUD: [
    { key: 'column', label: 'words' },
    { key: 'frequenciesColumn', label: 'frequencies' },
  ],
} as const

const SERIES_OPTION: OptionSchema = {
  name: 'string',
  type: 'string',
  color: 'string',
  yAxis: 'number',
  curve: 'string',
}

const AXIS_OPTION: OptionSchema = {
  type: 'string',
  opposite: 'boolean',
  rangeMin: 'number',
  rangeMax: 'number',
}

const REFERENCE_LINE: OptionSchema = {
  value: 'number',
  label: 'string',
  color: 'string',
  axis: 'string',
}

const TABLE_COLUMN: OptionSchema = {
  name: 'string',
  visible: 'boolean',
  order: 'number',
  title: 'string',
  type: 'string',
  displayAs: 'string',
}

const WORD_LIMIT: OptionSchema = {
  min: 'number',
  max: 'number',
}

export const CORE_PUBLIC_OPTIONS = {
  CHART: {
    globalSeriesType: 'string',
    columnMapping: { stringMap: true },
    seriesOptions: { objectMap: SERIES_OPTION },
    yAxis: { array: { object: AXIS_OPTION } },
    xAxis: { object: { type: 'string' } },
    series: { object: { stacking: 'string' } },
    stacking: 'string',
    swappedAxes: 'boolean',
    reverseX: 'boolean',
    showDataLabels: 'boolean',
    donut: 'boolean',
    lineStyle: 'string',
    referenceLines: { array: { object: REFERENCE_LINE } },
    legend: { object: { enabled: 'boolean' } },
    showLegend: 'boolean',
    indexed: 'boolean',
  },
  COUNTER: {
    counterColName: 'string',
    counterLabel: 'string',
    countRow: 'boolean',
    rowNumber: 'number',
    targetRowNumber: 'number',
    targetColName: 'string',
    stringPrefix: 'string',
    stringSuffix: 'string',
    stringDecimal: 'number',
  },
  TABLE: { columns: { array: { object: TABLE_COLUMN } } },
  MAP: {
    latColName: 'string',
    lonColName: 'string',
    classify: 'string',
    tooltip: { object: { enabled: 'boolean', template: 'string' } },
    popup: { object: { enabled: 'boolean', template: 'string' } },
  },
  CHOROPLETH: {
    mapType: 'string',
    keyColumn: 'string',
    targetField: 'string',
    valueColumn: 'string',
    boundarySource: 'string',
    geometryColumn: 'string',
  },
  PIVOT: {
    rowField: 'string',
    colField: 'string',
    valueField: 'string',
    aggregation: 'string',
  },
  FUNNEL: {
    stepColumn: 'string',
    valueColumn: 'string',
    sortOrder: 'string',
  },
  DETAILS: { columns: { array: 'string' } },
  HEATMAP: {
    columnMapping: { stringMap: true },
    aggregation: 'string',
    showValues: 'string',
    clipOutliers: 'boolean',
    sortRows: 'string',
  },
  BOXPLOT: { columnMapping: { stringMap: true } },
  SANKEY: { columnMapping: { stringMap: true } },
  COHORT: {
    dateColumn: 'string',
    stageColumn: 'string',
    totalColumn: 'string',
    valueColumn: 'string',
    timeInterval: 'string',
    mode: 'string',
  },
  SUNBURST_SEQUENCE: { valueColumn: 'string' },
  KPI_HISTORY: {
    timeColumn: 'string',
    valueColumn: 'string',
    unit: 'string',
    target: { object: { value: 'number', direction: 'string' } },
    thresholds: { object: { atRisk: 'number', breached: 'number' } },
  },
  WORD_CLOUD: {
    column: 'string',
    frequenciesColumn: 'string',
    wordLengthLimit: { object: WORD_LIMIT },
    wordCountLimit: { object: WORD_LIMIT },
  },
} satisfies Record<string, OptionSchema>
