'use client'

import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SuggestInput, type Suggestion } from '@/components/shared/suggest-input'
import { systemFieldsFor } from '@/lib/gbfs-fields'
import { LANGUAGE_SUBTAGS } from '@/lib/language-subtags'
import { SUBSECTION_HEADING } from '@/lib/section-heading'

interface SystemInfoSectionProps {
  version: string
  value: Record<string, string>
  onChange: (field: string, next: string) => void
  errors: Record<string, string>
  timezones: string[]
}

const LANGUAGE_SUGGESTIONS: Suggestion[] = LANGUAGE_SUBTAGS.map(([value, label]) => ({
  value,
  label,
}))

export function SystemInfoSection({
  version,
  value,
  onChange,
  errors,
  timezones,
}: SystemInfoSectionProps) {
  const prefix = useId()
  const suggestions: Record<string, Suggestion[]> = {
    language: LANGUAGE_SUGGESTIONS,
    timezone: timezones.map((zone) => ({ value: zone })),
  }

  return (
    <div className="space-y-3">
      <h2 className={SUBSECTION_HEADING}>System</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {systemFieldsFor(version).map((field) => (
          <div key={field} className="space-y-1">
            <Label htmlFor={`${prefix}-${field}`} className="font-mono text-xs" required>
              {field}
            </Label>
            {suggestions[field]?.length ? (
              <SuggestInput
                id={`${prefix}-${field}`}
                value={value[field] ?? ''}
                onChange={(next) => onChange(field, next)}
                suggestions={suggestions[field]}
                invalid={Boolean(errors[field])}
                required
              />
            ) : (
              <Input
                id={`${prefix}-${field}`}
                type="text"
                value={value[field] ?? ''}
                aria-invalid={Boolean(errors[field])}
                onChange={(event) => onChange(field, event.target.value)}
                required
                aria-required="true"
              />
            )}
            {errors[field] && (
              <p role="alert" className="text-sm text-destructive">
                {errors[field]}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
