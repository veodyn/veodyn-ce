import { registerVisualization, type VisualizationPlugin } from '@veodyn/viz'
import { helloPanelPlugin } from './hello-panel'

export const EXAMPLE_VISUALIZATIONS: readonly VisualizationPlugin[] = [helloPanelPlugin]

export function registerExampleVisualizations(): void {
  for (const plugin of EXAMPLE_VISUALIZATIONS) {
    registerVisualization(plugin)
  }
}

export { registerExampleVisualizations as register }
