import type { MockQueryParameter, ParameterValue } from '@/lib/mock-data'

export interface WidgetLike {
  options: { parameterMappings?: Record<string, unknown> }
  visualization?: {
    query: {
      id: number
      options?: { parameters?: MockQueryParameter[] }
    }
  }
}

interface MappingEntry {
  type?: string
  mapTo?: string
  value?: ParameterValue
  title?: string
}

const DASHBOARD_KINDS = ['dashboard-add-new', 'dashboard-map-to-existing']

function mappingsOf(widget: WidgetLike): Record<string, MappingEntry> {
  const raw = widget.options?.parameterMappings
  return raw && typeof raw === 'object' ? (raw as Record<string, MappingEntry>) : {}
}

function parametersOf(widget: WidgetLike): MockQueryParameter[] {
  return widget.visualization?.query?.options?.parameters ?? []
}

export function collectDashboardParameters(widgets: WidgetLike[]): MockQueryParameter[] {
  const byName = new Map<string, MockQueryParameter>()

  for (const widget of widgets) {
    const definitions = parametersOf(widget)
    for (const [paramName, mapping] of Object.entries(mappingsOf(widget))) {
      if (!DASHBOARD_KINDS.includes(mapping?.type ?? '')) continue

      const definition = definitions.find((p) => p.name === paramName)
      if (!definition) continue

      const name = mapping.mapTo || paramName
      if (byName.has(name)) continue
      byName.set(name, { ...definition, name, title: mapping.title || definition.title })
    }
  }

  return [...byName.values()]
}

export function widgetParameters(
  widget: WidgetLike,
  dashboardValues: Record<string, unknown>
): Record<string, unknown> {
  const mappings = mappingsOf(widget)
  const values: Record<string, unknown> = {}

  for (const definition of parametersOf(widget)) {
    const mapping = mappings[definition.name]

    if (mapping?.type === 'static-value') {
      values[definition.name] = mapping.value
      continue
    }

    if (DASHBOARD_KINDS.includes(mapping?.type ?? '')) {
      const name = mapping?.mapTo || definition.name
      values[definition.name] = name in dashboardValues ? dashboardValues[name] : definition.value
      continue
    }

    values[definition.name] = definition.value
  }

  return values
}
