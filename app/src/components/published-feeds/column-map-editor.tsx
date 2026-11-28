'use client'

import type { GtfsField } from '@/lib/gtfs-fields'
import { RequiredMarker } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

interface ColumnMapEditorProps {
  columns: string[]
  fields: GtfsField[]
  selection: Record<string, string | null>
  onChange: (field: string, column: string | null) => void
  fieldErrors?: Record<string, string>
}

const NOT_MAPPED = '__not_mapped__'

export function ColumnMapEditor({ columns, fields, selection, onChange, fieldErrors }: ColumnMapEditorProps) {
  if (columns.length === 0) {
    return (
      <Table>
        <TableBody>
          <TableRow>
            <TableCell className="whitespace-normal py-4 text-sm text-muted-foreground">
              This query has not produced a result yet, so its columns are unknown. The mapping can
              still be saved, but nothing has checked it.
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )
  }

  const items = [{ value: NOT_MAPPED, label: 'Not mapped' }, ...columns.map((c) => ({ value: c, label: c }))]

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Field</TableHead>
          <TableHead>Column</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {fields.map((field) => {
          const value = selection[field.name] ?? NOT_MAPPED
          const fieldError = fieldErrors?.[field.name]
          return (
            <TableRow key={field.name}>
              <TableCell className="align-top">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-sm">{field.name}</span>
                  {field.required && <RequiredMarker />}
                </div>
                {fieldError && (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    {fieldError}
                  </p>
                )}
              </TableCell>
              <TableCell>
                <Select
                  items={items}
                  value={value}
                  onValueChange={(v) => {
                    if (v == null) return
                    onChange(field.name, v === NOT_MAPPED ? null : v)
                  }}
                  required={field.required}
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={field.name}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
