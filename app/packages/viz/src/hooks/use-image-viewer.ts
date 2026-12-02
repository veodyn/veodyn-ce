'use client'

import { useCallback, useMemo, useState } from 'react'
import { resolveImageCell, type ColumnDisplayOptions, type ImageCell } from '../lib/visualizations/column-display'

const UNRESOLVED_TAG = /\{\{[^{}]*\}\}/

interface ColumnImages {
  images: ImageCell[]
  positionByRow: Map<number, number>
}

function collectColumnImages(
  rows: Record<string, unknown>[],
  column: ColumnDisplayOptions
): ColumnImages {
  const images: ImageCell[] = []
  const positionByRow = new Map<number, number>()
  rows.forEach((row, rowIndex) => {
    const image = resolveImageCell(column, row, row[column.name])
    if (!image || UNRESOLVED_TAG.test(image.src)) return
    positionByRow.set(rowIndex, images.length)
    images.push(image)
  })
  return { images, positionByRow }
}

export function useImageViewer(
  rows: Record<string, unknown>[],
  configByName: Map<string, ColumnDisplayOptions>
) {
  const imagesByColumn = useMemo(() => {
    const byColumn = new Map<string, ColumnImages>()
    for (const column of configByName.values()) {
      if (column.displayAs === 'image') byColumn.set(column.name, collectColumnImages(rows, column))
    }
    return byColumn
  }, [rows, configByName])

  const [open, setOpen] = useState<{ column: string; index: number } | null>(null)

  const openerFor = useCallback(
    (columnName: string, rowIndex: number): (() => void) | undefined => {
      const position = imagesByColumn.get(columnName)?.positionByRow.get(rowIndex)
      if (position === undefined) return undefined
      return () => setOpen({ column: columnName, index: position })
    },
    [imagesByColumn]
  )

  const images = open ? imagesByColumn.get(open.column)?.images ?? [] : []

  return {
    openerFor,
    viewerProps: {
      images,
      index: open && open.index < images.length ? open.index : null,
      onIndexChange: (index: number) => setOpen((current) => (current ? { ...current, index } : current)),
      onClose: () => setOpen(null),
    },
  }
}
