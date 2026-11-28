import { createElement } from 'react'
import { Sparkles } from 'lucide-react'
import { PLUGIN_API_VERSION, type VisualizationPlugin } from '@veodyn/viz'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const HELLO_PANEL_TYPE = 'EXAMPLE_HELLO_PANEL'

function HelloPanelRenderer() {
  return createElement(
    Card,
    null,
    createElement(CardHeader, null, createElement(CardTitle, null, 'Hello Panel')),
    createElement(
      CardContent,
      null,
      'The example plugin package, wired through the same seam a tenant package uses.'
    )
  )
}

export const helloPanelPlugin: VisualizationPlugin = {
  apiVersion: PLUGIN_API_VERSION,
  type: HELLO_PANEL_TYPE,
  displayName: 'Hello Panel',
  icon: Sparkles,
  defaultOptions: {},

  needs: 'none',

  authoringOptions: {},

  audience: 'analyst',

  Renderer: HelloPanelRenderer,
}
