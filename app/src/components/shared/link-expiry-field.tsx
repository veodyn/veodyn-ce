'use client'

import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface LinkExpiryFieldProps {
  value: string
  onChange: (value: string) => void
  label?: string
  description?: string
  disabled?: boolean
}

export function toExpiresAt(value: string): string | null {
  if (!value.trim()) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

export function LinkExpiryField({
  value,
  onChange,
  label = 'Link expires',
  description = 'Leave empty for a link that does not expire.',
  disabled,
}: LinkExpiryFieldProps) {
  const inputId = useId()
  const describedById = `${inputId}-description`

  return (
    <div>
      <Label htmlFor={inputId} className="mb-1 block">
        {label}
      </Label>
      <Input
        id={inputId}
        type="datetime-local"
        value={value}
        disabled={disabled}
        aria-describedby={describedById}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full max-w-xs"
      />
      <p id={describedById} className="mt-1 text-xs text-muted-foreground">
        {description}
      </p>
    </div>
  )
}
