'use client'

import { ItemsTable, type Column } from '@/components/shared/items-table'
import { NoData } from '@/components/ui/no-data'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { MICRO_LABEL } from '@/lib/section-heading'

export function OwnedSection<T>({
  title,
  isLoading,
  isError,
  items,
  columns,
  rowKey,
  emptyMessage,
  errorMessage,
}: {
  title: string
  isLoading: boolean
  isError: boolean
  items: T[]
  columns: Column<T>[]
  rowKey: (item: T) => string | number
  emptyMessage: string
  errorMessage: string
}) {
  return (
    <section>
      <h3 className={`mb-2 ${MICRO_LABEL}`}>{title}</h3>
      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <SkeletonCard lines={2} />
        ) : isError ? (
          <NoData message={errorMessage} />
        ) : (
          <ItemsTable columns={columns} items={items} rowKey={rowKey} emptyMessage={emptyMessage} />
        )}
      </div>
    </section>
  )
}
