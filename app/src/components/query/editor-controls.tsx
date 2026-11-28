'use client'

import { useId } from 'react'
import { Play, Save, AlignLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

interface EditorControlsProps {
  onExecute: () => void
  onSave: () => void
  onFormat: () => void
  isExecuting: boolean
  isSaving: boolean
  isDirty: boolean
  autoLimit: boolean
  onAutoLimitChange: (value: boolean) => void
  showAutoLimit: boolean
}

export function EditorControls({
  onExecute,
  onSave,
  onFormat,
  isExecuting,
  isSaving,
  isDirty,
  autoLimit,
  onAutoLimitChange,
  showAutoLimit,
}: EditorControlsProps) {
  const autoLimitId = useId()

  return (
    <div className="flex items-center gap-2 px-3 py-2 border-b bg-card">
      <Button onClick={onExecute} disabled={isExecuting}>
        {isExecuting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Play className="h-4 w-4" />
        )}
        Run
      </Button>
      <Button variant="outline" onClick={onSave} disabled={isSaving || !isDirty}>
        {isSaving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        Save{isDirty ? ' *' : ''}
      </Button>
      <Button variant="outline" onClick={onFormat}>
        <AlignLeft className="h-4 w-4" />
        Format
      </Button>
      <div className="flex-1" />
      {showAutoLimit && (
        <div className="flex items-center gap-1.5">
          <Checkbox id={autoLimitId} checked={autoLimit} onCheckedChange={onAutoLimitChange} />
          <Label htmlFor={autoLimitId} className="text-xs text-muted-foreground cursor-pointer">
            LIMIT 1000
          </Label>
        </div>
      )}
    </div>
  )
}
