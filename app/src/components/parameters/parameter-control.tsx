'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { MockQueryParameter } from '@/lib/mock-data'
import {
  DYNAMIC_DATES,
  DYNAMIC_DATE_RANGES,
  isDateRangeValue,
  isRangeType,
  type DateRangeValue,
} from '@/lib/parameters/dynamic-dates'
import { QueryBasedDropdown } from './query-based-dropdown'

interface ParameterControlProps {
  parameter: MockQueryParameter
  id: string
  value: unknown
  onChange: (value: unknown) => void
}

const CUSTOM = 'custom'

function dateInputProps(type: string): { type: string; step?: string } {
  if (type === 'date' || type === 'date-range') return { type: 'date' }
  if (type === 'datetime-with-seconds' || type === 'datetime-range-with-seconds') {
    return { type: 'datetime-local', step: '1' }
  }
  return { type: 'datetime-local' }
}

function asRange(value: unknown): DateRangeValue {
  return isDateRangeValue(value) ? value : { start: '', end: '' }
}

function presetKeyOf(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('d_') ? value.slice(2) : null
}

function RangeControl({ parameter, value, onChange }: Omit<ParameterControlProps, 'id'>) {
  const title = parameter.title || parameter.name
  const inputProps = dateInputProps(parameter.type)
  const presetKey = presetKeyOf(value)
  const range = asRange(value)

  const setEnd = (end: keyof DateRangeValue, next: string) => {
    onChange({ ...range, [end]: next })
  }

  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{title}</span>
      <div className="flex items-center gap-2">
        <Select
          value={presetKey ?? CUSTOM}
          onValueChange={(v) => onChange(v === CUSTOM ? { start: '', end: '' } : `d_${v}`)}
        >
          <SelectTrigger size="sm" aria-label={`${title} preset`} className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={CUSTOM}>Custom range</SelectItem>
            {DYNAMIC_DATE_RANGES.map((preset) => (
              <SelectItem key={preset.key} value={preset.key}>
                {preset.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!presetKey && (
          <>
            <Input
              {...inputProps}
              aria-label={`${title} start`}
              value={range.start}
              onChange={(e) => setEnd('start', e.target.value)}
              className="h-8"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              {...inputProps}
              aria-label={`${title} end`}
              value={range.end}
              onChange={(e) => setEnd('end', e.target.value)}
              className="h-8"
            />
          </>
        )}
      </div>
    </div>
  )
}

export function ParameterControl({ parameter, id, value, onChange }: ParameterControlProps) {
  const title = parameter.title || parameter.name

  if (isRangeType(parameter.type)) {
    return <RangeControl parameter={parameter} value={value} onChange={onChange} />
  }

  const isQueryWidget = parameter.type === 'query' && parameter.queryId
  const isDate = parameter.type === 'date' || parameter.type.startsWith('datetime')
  const isMulti = Boolean(parameter.multiValuesOptions)
  const selected = Array.isArray(value) ? value : []

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {title}
      </Label>
      {isQueryWidget ? (
        <QueryBasedDropdown
          id={id}
          queryId={parameter.queryId as number}
          value={value}
          onChange={onChange}
          multiple={isMulti}
        />
      ) : parameter.type === 'enum' && isMulti ? (
        <Select multiple value={selected} onValueChange={onChange}>
          <SelectTrigger id={id} size="sm" className="min-w-32">
            <SelectValue placeholder="None">
              {(v: string[]) =>
                v.length === 0 ? 'None' : v.length === 1 ? v[0] : `${v.length} selected`
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(parameter.enumOptions ?? '').split('\n').map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : parameter.type === 'enum' ? (
        <Select value={String(value ?? '')} onValueChange={onChange}>
          <SelectTrigger id={id} size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(parameter.enumOptions ?? '').split('\n').map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : isDate ? (
        <div className="flex items-center gap-2">
          <Input
            {...dateInputProps(parameter.type)}
            id={id}
            value={String(value ?? '')}
            onChange={(e) => onChange(e.target.value)}
            className="h-8"
          />
          <Select
            value={presetKeyOf(value) ?? CUSTOM}
            onValueChange={(v) => onChange(v === CUSTOM ? '' : `d_${v}`)}
          >
            <SelectTrigger size="sm" aria-label={`${title} preset`} className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={CUSTOM}>Exact date</SelectItem>
              {DYNAMIC_DATES.map((preset) => (
                <SelectItem key={preset.key} value={preset.key}>
                  {preset.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <Input
          id={id}
          type={parameter.type === 'number' ? 'number' : 'text'}
          value={String(value ?? '')}
          onChange={(e) =>
            onChange(parameter.type === 'number' ? Number(e.target.value) : e.target.value)
          }
          className="h-8 w-32"
        />
      )}
    </div>
  )
}
