'use client'

import { useEffect, useId, useState } from 'react'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/shared/icon-button'
import type { MockQueryParameter } from '@/lib/mock-data'
import { sameParameterValue } from '@/lib/parameters/dynamic-dates'
import { ParameterControl } from './parameter-control'

interface ParametersBarProps {
  parameters: MockQueryParameter[]
  onChange: (values: Record<string, unknown>) => void
  onDirtyChange?: (count: number) => void
  onEditParameter?: (parameter: MockQueryParameter) => void
}

function initialValues(parameters: MockQueryParameter[]): Record<string, unknown> {
  const initial: Record<string, unknown> = {}
  for (const p of parameters) {
    initial[p.name] = p.value
  }
  return initial
}

export function ParametersBar({
  parameters,
  onChange,
  onDirtyChange,
  onEditParameter,
}: ParametersBarProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => initialValues(parameters))
  const [applied, setApplied] = useState<Record<string, unknown>>(() => initialValues(parameters))
  const baseId = useId()

  const valueOf = (p: MockQueryParameter) => (p.name in values ? values[p.name] : p.value)
  const appliedOf = (p: MockQueryParameter) => (p.name in applied ? applied[p.name] : p.value)

  const dirtyCount = parameters.filter((p) => !sameParameterValue(valueOf(p), appliedOf(p))).length

  useEffect(() => {
    onDirtyChange?.(dirtyCount)
  }, [dirtyCount, onDirtyChange])

  const handleChange = (name: string, value: unknown) => {
    setValues({ ...values, [name]: value })
  }

  const handleApply = () => {
    const complete = Object.fromEntries(parameters.map((p) => [p.name, valueOf(p)]))
    setApplied(complete)
    onChange(complete)
  }

  if (parameters.length === 0) return null

  return (
    <div className="flex items-end gap-3 p-3 bg-card border rounded-md mb-4 flex-wrap">
      {parameters.map((param) => (
        <div key={param.name} className="flex items-end gap-1">
          <ParameterControl
            parameter={param}
            id={`${baseId}-${param.name}`}
            value={valueOf(param)}
            onChange={(value) => handleChange(param.name, value)}
          />
          {onEditParameter && (
            <IconButton
              tooltip={`Settings for ${param.title || param.name}`}
              variant="ghost"
              size="icon-xs"
              className="mb-1"
              onClick={() => onEditParameter(param)}
            >
              <Settings2 className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
      ))}
      <Button onClick={handleApply} className="h-8">
        Apply Changes
      </Button>
      {dirtyCount > 0 && (
        <span role="status" className="self-center text-xs text-muted-foreground">
          {dirtyCount === 1 ? '1 change not applied' : `${dirtyCount} changes not applied`}
        </span>
      )}
    </div>
  )
}
