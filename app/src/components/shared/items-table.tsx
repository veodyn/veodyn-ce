'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import { ArrowUpDown, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { NoData } from '@/components/ui/no-data'
import { Paginator } from '@/components/shared/paginator'
import { cn } from '@/lib/utils'

export type SortValue = string | number | boolean | null | undefined

export const LIST_PAGE_SIZE = 25

export interface Column<T> {
  key: string
  title: string
  render: (item: T) => React.ReactNode
  sortValue?: (item: T) => SortValue
  width?: string
}

export interface SortState {
  key: string
  dir: 'asc' | 'desc'
}

interface ItemsTableProps<T> {
  columns: Column<T>[]
  items: T[]
  rowKey: (item: T) => string | number
  onRowClick?: (item: T) => void
  className?: string
  emptyMessage?: string
  defaultSort?: SortState
  pageSize?: number
  pageKey?: string | number
}

function compare(a: SortValue, b: SortValue, direction: 1 | -1): number {
  const aMissing = a === null || a === undefined || a === ''
  const bMissing = b === null || b === undefined || b === ''
  if (aMissing && bMissing) return 0
  if (aMissing) return 1
  if (bMissing) return -1
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction
  if (typeof a === 'boolean' && typeof b === 'boolean') return (Number(a) - Number(b)) * direction
  return (
    String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * direction
  )
}

export function ItemsTable<T>({
  columns,
  items,
  rowKey,
  onRowClick,
  className,
  emptyMessage = 'No items found',
  defaultSort,
  pageSize,
  pageKey,
}: ItemsTableProps<T>) {
  const [sort, setSort] = useState<SortState | null>(defaultSort ?? null)
  const [page, setPage] = useState(1)

  const [seenPageKey, setSeenPageKey] = useState(pageKey)
  if (pageKey !== seenPageKey) {
    setSeenPageKey(pageKey)
    setPage(1)
  }

  const handleSort = (key: string) => {
    setSort((current) =>
      current?.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    )
  }

  const sorted = useMemo(() => {
    const column = sort ? columns.find((c) => c.key === sort.key) : undefined
    if (!sort || !column?.sortValue) return items
    const sortValue = column.sortValue
    const direction: 1 | -1 = sort.dir === 'asc' ? 1 : -1
    return [...items].sort((a, b) => compare(sortValue(a), sortValue(b), direction))
  }, [columns, items, sort])

  const totalPages = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1
  const currentPage = Math.min(page, totalPages)
  const visible = pageSize
    ? sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    : sorted

  if (items.length === 0) {
    return <NoData message={emptyMessage} />
  }

  return (
    <>
      <div className={cn('overflow-x-auto', className)}>
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col) => {
                const active = sort?.key === col.key
                return (
                  <TableHead
                    key={col.key}
                    scope="col"
                    aria-sort={
                      col.sortValue
                        ? active
                          ? sort.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                        : undefined
                    }
                    className={cn(
                      'text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider px-4 py-3',
                      col.width
                    )}
                  >
                    {col.sortValue ? (
                      <Button
                        variant="ghost"
                        onClick={() => handleSort(col.key)}
                        className="h-auto gap-1 p-0 text-xs font-mono uppercase tracking-wider text-muted-foreground hover:bg-transparent hover:text-foreground"
                      >
                        {col.title}
                        {active ? (
                          sort.dir === 'asc' ? (
                            <ChevronUp className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3 w-3" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />
                        )}
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1">{col.title}</span>
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((item) => (
              <TableRow
                key={rowKey(item)}
                {...(onRowClick && {
                  tabIndex: 0,
                  onClick: () => onRowClick(item),
                  onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onRowClick(item)
                    }
                  },
                })}
                className={cn(onRowClick && 'cursor-pointer')}
              >
                {columns.map((col) => (
                  <TableCell key={col.key} className="px-4 py-3 text-sm">
                    {col.render(item)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pageSize ? (
        <Paginator
          page={currentPage}
          totalPages={totalPages}
          onChange={setPage}
          className="mb-4"
        />
      ) : null}
    </>
  )
}
