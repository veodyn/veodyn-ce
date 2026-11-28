import type { QueryResultData } from '../../types/viz-data'
import { CORE_AUTHORING } from './authoring/core-authoring'
import type { AuthoringSchema } from './authoring/types'
import { CHAT_GUIDE_MAX_CHARS, PLUGIN_API_VERSION, type VisualizationPlugin } from './plugin'

export type VisualizationOrigin = 'core' | 'plugin'

export interface RegisteredVisualization {
  plugin: VisualizationPlugin
  origin: VisualizationOrigin
}

const registry = new Map<string, RegisteredVisualization>()

export function registerVisualization(
  plugin: VisualizationPlugin,
  origin: VisualizationOrigin = 'plugin'
): void {
  if (plugin.apiVersion !== PLUGIN_API_VERSION) {
    throw new Error(
      `Visualization plugin "${plugin.type}" targets API version ${plugin.apiVersion}, ` +
        `but this build is version ${PLUGIN_API_VERSION}.`
    )
  }
  if (registry.has(plugin.type)) {
    throw new Error(`Visualization type "${plugin.type}" is already registered.`)
  }
  registry.set(plugin.type, { plugin: withoutOverlongGuides(plugin), origin })
}

function overlong(guide: string | undefined): boolean {
  return guide !== undefined && guide.length > CHAT_GUIDE_MAX_CHARS
}

export function chatGuideProblems(plugin: VisualizationPlugin): string[] {
  return (plugin.choices ?? [])
    .filter((choice) => overlong(choice.guide))
    .map(
      (choice) =>
        `Visualization plugin "${plugin.type}" choice "${choice.id}" has a guide of ${choice.guide?.length} ` +
        `characters; the chat accepts at most ${CHAT_GUIDE_MAX_CHARS}.`
    )
}

function withoutOverlongGuides(plugin: VisualizationPlugin): VisualizationPlugin {
  const problems = chatGuideProblems(plugin)
  if (problems.length === 0) return plugin
  for (const problem of problems) console.error(`${problem} The guide is dropped.`)
  return {
    ...plugin,
    choices: plugin.choices?.map((choice) => {
      if (!overlong(choice.guide)) return choice
      return { ...choice, guide: undefined }
    }),
  }
}

export function getVisualization(type: string): VisualizationPlugin | undefined {
  return registry.get(type)?.plugin
}

export function listVisualizations(
  enabled?: readonly string[] | null
): VisualizationPlugin[] {
  const all = [...registry.values()].map((entry) => entry.plugin)
  if (enabled == null) return all
  const wanted = new Set(enabled)
  return all.filter((plugin) => wanted.has(plugin.type))
}

export function authoringFor(type: string): AuthoringSchema | null {
  if (Object.hasOwn(CORE_AUTHORING, type)) return CORE_AUTHORING[type]
  return registry.get(type)?.plugin.authoringOptions ?? null
}

export function registeredTypes(): string[] {
  return [...registry.keys()]
}

export function registeredVisualizations(): RegisteredVisualization[] {
  return [...registry.values()]
}

export function visualizationOrigin(type: string): VisualizationOrigin | undefined {
  return registry.get(type)?.origin
}

export function visualizationLabel(type: string): string {
  const entry = registry.get(type)
  if (!entry) return type
  return entry.origin === 'plugin' ? `Plugin[${entry.plugin.displayName}]` : entry.plugin.displayName
}

export function validateVisualization(
  type: string,
  options: Record<string, unknown>,
  data: QueryResultData
): string[] {
  const plugin = registry.get(type)?.plugin
  if (!plugin?.validate) return []
  try {
    return plugin.validate(options, data)
  } catch (error) {
    console.error(`Visualization plugin "${type}" threw from validate()`, error)
    return []
  }
}
