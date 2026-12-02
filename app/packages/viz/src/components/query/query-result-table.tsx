'use client'

import { useState, useMemo } from 'react'
import { Download, Search, ChevronDown } from 'lucide-react'
import type { QueryResultData } from '../../types/viz-data'
import { cn } from '../../lib/utils'
import { downloadCSV, downloadTSV } from '../../lib/download'
import { useResultDownloads, type ResultDownloads } from '../../lib/result-downloads'
import type { RedashTableColumnOptions } from '../../services/redash/visualization-options'
import { displayColumns } from '../../lib/filters/result-filters'
import { reorderColumns } from '../../lib/table-columns'
import { useColumnDrag } from '../../hooks/use-column-drag'
import { useImageViewer } from '../../hooks/use-image-viewer'
import { ImageViewer } from './image-viewer'
import { ResultCell } from './result-cell'
import { Button } from '../ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../ui/input-group'
import { Table, TableHeader, TableBody, TableRow, TableHead } from '../ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

interface QueryResultTableProps {
  data: QueryResultData
  className?: string
  columns?: RedashTableColumnOptions[]
  downloads?: ResultDownloads
  onColumnsChange?: (columns: RedashTableColumnOptions[]) => void
}

export function applyColumnConfig(data: QueryResultData, columnConfig?: RedashTableColumnOptions[]): QueryResultData {
  data = { ...data, columns: displayColumns(data.columns) }

  if (!columnConfig || columnConfig.length === 0) return data

  const configByName = new Map(columnConfig.map((c) => [c.name, c]))
  const visible = data.columns.filter((c) => configByName.get(c.name)?.visible !== false)
  const ordered = [...visible].sort((a, b) => {
    const orderA = configByName.get(a.name)?.order ?? Infinity
    const orderB = configByName.get(b.name)?.order ?? Infinity
    return orderA - orderB
  })
  const columns = ordered.map((c) => {
    const title = configByName.get(c.name)?.title
    return title ? { ...c, friendly_name: title } : c
  })

  return { columns, rows: data.rows }
}

export function QueryResultTable({
  data: rawData,
  className,
  columns: columnConfig,
  downloads: downloadsProp,
  onColumnsChange,
}: QueryResultTableProps) {
  const data = useMemo(() => applyColumnConfig(rawData, columnConfig), [rawData, columnConfig])
  const { dragProps, dragClassName } = useColumnDrag(
    onColumnsChange &&
      ((moved, target) => onColumnsChange(reorderColumns(rawData.columns, columnConfig, moved, target)))
  )
  const configByName = useMemo(
    () => new Map((columnConfig ?? []).map((c) => [c.name, c])),
    [columnConfig]
  )
  const contextDownloads = useResultDownloads()
  const downloads = downloadsProp ?? contextDownloads
  const canDownload = !!downloads && (downloads.csv || downloads.tsv || !!downloads.xlsxHref)
  const [search, setSearch] = useState('')
  const [sortCol, setSortCol] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const pageSize = 50

  const filteredRows = useMemo(() => {
    const visibleCols = data.columns.map((c) => c.name)
    let rows = data.rows
    if (search) {
      const s = search.toLowerCase()
      rows = rows.filter((row) =>
        visibleCols.some((name) =>
          String(row[name]).toLowerCase().includes(s)
        )
      )
    }
    if (sortCol) {
      rows = [...rows].sort((a, b) => {
        const aVal = a[sortCol]
        const bVal = b[sortCol]
        if (aVal == null) return 1
        if (bVal == null) return -1
        const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0
        return sortDir === 'asc' ? cmp : -cmp
      })
    }
    return rows
  }, [data.columns, data.rows, search, sortCol, sortDir])

  const { openerFor, viewerProps } = useImageViewer(filteredRows, configByName)

  const pagedRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize)
  const totalPages = Math.ceil(filteredRows.length / pageSize)

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortCol(col)
      setSortDir('asc')
    }
  }

  return (
    <div data-veodyn-part="table" className={cn('flex flex-col', className)}>
      <div data-veodyn-part="table-toolbar" className="flex items-center gap-2 px-3 py-2 border-b">
        <InputGroup className="w-48">
          <InputGroupAddon>
            <Search className="h-3.5 w-3.5" />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0) }}
            placeholder="Search results..."
          />
        </InputGroup>
        <span className="text-xs text-muted-foreground">
          {filteredRows.length} {filteredRows.length === 1 ? 'row' : 'rows'}
        </span>
        <div className="flex-1" />
        {downloads && canDownload && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Download className="h-3 w-3" />
              Download
              <ChevronDown className="h-3 w-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {downloads.csv && <DropdownMenuItem onClick={() => downloadCSV(data)}>CSV</DropdownMenuItem>}
              {downloads.tsv && <DropdownMenuItem onClick={() => downloadTSV(data)}>TSV</DropdownMenuItem>}
              {downloads.xlsxHref && (
                <DropdownMenuItem render={<a href={downloads.xlsxHref} download />}>
                  Excel (.xlsx)
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="flex flex-1 min-h-0">
        <Table>
          <TableHeader className="sticky top-0 bg-card z-10">
            <TableRow className="border-b">
              {data.columns.map((col) => (
                <TableHead
                  key={col.name}
                  data-veodyn-part="table-head"
                  {...dragProps(col.name)}
                  onClick={() => handleSort(col.name)}
                  className={cn(
                    'text-left text-xs font-mono font-medium text-muted-foreground px-3 py-2 cursor-pointer hover:text-foreground whitespace-nowrap',
                    dragClassName(col.name)
                  )}
                >
                  {col.friendly_name}
                  {sortCol === col.name && (sortDir === 'asc' ? ' ↑' : ' ↓')}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.map((row, i) => (
              <TableRow key={page * pageSize + i} data-veodyn-part="table-row" className="hover:bg-muted/30">
                {data.columns.map((col) => (
                  <ResultCell
                    key={col.name}
                    value={row[col.name]}
                    row={row}
                    columnType={col.type}
                    config={configByName.get(col.name)}
                    onOpenImage={openerFor(col.name, page * pageSize + i)}
                  />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {totalPages > 1 && (
        <div data-veodyn-part="pagination" className="flex items-center justify-center gap-2 px-3 py-2 border-t text-xs">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Prev
          </Button>
          <span className="text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
      <ImageViewer {...viewerProps} />
    </div>
  )
}
