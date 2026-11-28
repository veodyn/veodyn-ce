'use client'

import { useConfig } from '@/components/config/config-provider'
import { RadioGroup, RadioGroupCard } from '@/components/ui/radio-group'
import { visibilityOf, visibleVizChoices } from '@/lib/viz-choices'

export interface VisualBuilderVizPickerProps {
  value: string
  disabled?: boolean
  onChange: (next: string) => void
}

export function VisualBuilderVizPicker({
  value,
  disabled = false,
  onChange,
}: VisualBuilderVizPickerProps) {
  const choices = visibleVizChoices(visibilityOf(useConfig()))

  if (choices.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No visualization types are enabled for this instance.
      </p>
    )
  }

  return (
    <RadioGroup
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === 'string') onChange(next)
      }}
      aria-label="Visualization type"
      className="grid-cols-2 sm:grid-cols-3"
    >
      {choices.map(({ id, label, Thumbnail }) => (
        <RadioGroupCard key={id} value={id}>
          <Thumbnail />
          {label}
        </RadioGroupCard>
      ))}
    </RadioGroup>
  )
}
