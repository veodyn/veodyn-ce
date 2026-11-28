'use client'

import { ParametersBar } from '@/components/parameters/parameters-bar'
import { ParameterSettingsDialog } from '@/components/parameters/parameter-settings-dialog'
import type { useEditorParameters } from './use-editor-parameters'

export function QueryEditorParameterStrip({
  params,
}: {
  params: ReturnType<typeof useEditorParameters>
}) {
  if (params.parameters.length === 0) return null

  return (
    <div className="px-4 pt-3">
      <ParametersBar
        parameters={params.parameters}
        onChange={params.applyValues}
        onEditParameter={params.openSettings}
      />
      {params.editing && (
        <ParameterSettingsDialog
          key={params.editing.name}
          open
          parameter={params.editing}
          onClose={params.closeSettings}
          onSave={params.saveSettings}
        />
      )}
    </div>
  )
}
