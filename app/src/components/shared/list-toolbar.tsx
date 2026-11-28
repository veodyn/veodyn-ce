'use client'

import { useId, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'

interface ListToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  searchLabel: string
  placeholder?: string
  count?: number
  noun?: string
  nounPlural?: string
  filters?: ReactNode
  trailing?: ReactNode
}

export function ListToolbar({
  search,
  onSearchChange,
  searchLabel,
  placeholder = 'Search...',
  count,
  noun = 'result',
  nounPlural,
  filters,
  trailing,
}: ListToolbarProps) {
  const fieldId = useId()

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {filters}
      <Label htmlFor={fieldId} className="sr-only">
        {searchLabel}
      </Label>
      <InputGroup className="w-64">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          id={fieldId}
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
        />
      </InputGroup>
      {count !== undefined && (
        <p role="status" className="text-sm text-muted-foreground">
          {count} {count === 1 ? noun : (nounPlural ?? `${noun}s`)}
        </p>
      )}
      {trailing}
    </div>
  )
}
