'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../shared/icon-button'
import type { MockVisualization, QueryResultData } from '../../types/viz-data'

interface DetailsRendererProps {
  visualization: MockVisualization
  data: QueryResultData
}

export function DetailsRenderer({ visualization, data }: DetailsRendererProps) {
  const [rowIndex, setRowIndex] = useState(0)
  const [pagedRows, setPagedRows] = useState(data.rows)
  const isNewResult = pagedRows !== data.rows
  if (isNewResult) {
    setPagedRows(data.rows)
    setRowIndex(0)
  }
  const currentIndex = isNewResult ? 0 : rowIndex

  const options = visualization.options as Record<string, unknown>
  const visibleColumns = (options.columns as string[]) || []

  const row = data.rows[currentIndex]
  if (!row) {
    return (
      <div data-veodyn-part="empty" className="p-4 text-sm text-muted-foreground">No data to display.</div>
    )
  }

  const columns = visibleColumns.length > 0
    ? data.columns.filter((c) => visibleColumns.includes(c.name))
    : data.columns

  return (
    <div data-veodyn-part="details" className="p-4">
      {data.rows.length > 1 && (
        <div className="flex items-center gap-2 mb-4">
          <IconButton
            tooltip="Previous row"
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={currentIndex === 0}
            onClick={() => setRowIndex(currentIndex - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <span className="text-sm text-muted-foreground">
            Row {currentIndex + 1} of {data.rows.length}
          </span>
          <IconButton
            tooltip="Next row"
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={currentIndex >= data.rows.length - 1}
            onClick={() => setRowIndex(currentIndex + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>
      )}
      <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        {columns.map((col) => (
          <div key={col.name} className="contents">
            <dt className="text-sm font-medium text-muted-foreground py-1">{col.friendly_name}</dt>
            <dd className="text-sm py-1 break-all">
              {row[col.name] != null ? String(row[col.name]) : <span className="text-muted-foreground italic">null</span>}
            </dd>
          </div>
        ))}
      </div>
    </div>
  )
}
