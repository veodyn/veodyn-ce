'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SchemaBrowser } from './schema-browser'
import { SnippetPicker } from './snippet-picker'
import type { MockDataSource, SchemaTable } from '@/lib/mock-data'

interface QueryEditorSidebarProps {
  dataSources: MockDataSource[]
  dataSourceId: number
  onDataSourceIdChange: (id: number) => void
  schema: SchemaTable[]
  onInsert: (text: string) => void
}

export function QueryEditorSidebar({
  dataSources,
  dataSourceId,
  onDataSourceIdChange,
  schema,
  onInsert,
}: QueryEditorSidebarProps) {
  return (
    <div className="w-[300px] border-r bg-card overflow-hidden flex flex-col">
      <div className="p-3 border-b">
        <Select
          value={dataSources.some((ds) => ds.id === dataSourceId) ? String(dataSourceId) : ''}
          items={dataSources.map((ds) => ({ label: ds.name, value: String(ds.id) }))}
          onValueChange={(v) => { if (v != null) onDataSourceIdChange(Number(v)) }}
        >
          <SelectTrigger aria-label="Data source" className="w-full h-8"><SelectValue placeholder="Select" /></SelectTrigger>
          <SelectContent>
            {dataSources.map((ds) => (
              <SelectItem key={ds.id} value={String(ds.id)}>{ds.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <SchemaBrowser schema={schema} dataSourceId={dataSourceId} onInsert={onInsert} />
      <SnippetPicker onInsert={onInsert} />
    </div>
  )
}
