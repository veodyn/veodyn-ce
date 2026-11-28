'use client'

import { TableCell } from '../ui/table'
import { useVizFormats } from '../../lib/viz-formats'
import {
  resolveImageCell,
  resolveLinkCell,
  type ColumnDisplayOptions,
} from '../../lib/visualizations/column-display'

interface ResultCellProps {
  value: unknown
  row: Record<string, unknown>
  columnType: string
  config?: ColumnDisplayOptions
}

export function ResultCell({ value, row, columnType, config }: ResultCellProps) {
  const formats = useVizFormats()
  const displayAs = config?.displayAs

  const text = () => {
    if (value == null) return 'null'
    if (displayAs === 'boolean') return String(Boolean(value))
    if (displayAs === 'datetime' || columnType === 'datetime') return formats.dateTime(value)
    if (columnType === 'date') return formats.date(value)
    if (displayAs === 'number' || columnType === 'float' || columnType === 'decimal' || columnType === 'integer') {
      return Number(value).toLocaleString()
    }
    return String(value)
  }

  if (config && displayAs === 'link') {
    const link = resolveLinkCell(config, row, value)
    if (link) {
      return (
        <TableCell data-veodyn-part="table-cell" className="max-w-[300px] truncate px-3 py-1.5 whitespace-nowrap">
          <a
            href={link.href}
            title={link.title}
            target={link.target}
            rel={link.rel}
            className="text-primary hover:underline"
          >
            {link.text}
          </a>
        </TableCell>
      )
    }
  }

  if (config && displayAs === 'image') {
    const image = resolveImageCell(config, row, value)
    if (image) {
      return (
        <TableCell data-veodyn-part="table-cell" className="px-3 py-1.5">
          <img
            src={image.src}
            alt={image.alt}
            title={image.title}
            width={image.width}
            height={image.height}
            className="max-h-16 w-auto"
          />
        </TableCell>
      )
    }
  }

  return (
    <TableCell data-veodyn-part="table-cell" className="max-w-[300px] truncate px-3 py-1.5 whitespace-nowrap">{text()}</TableCell>
  )
}
