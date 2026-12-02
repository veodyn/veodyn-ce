'use client'

import { TableCell } from '../ui/table'
import { IconButton } from '../shared/icon-button'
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
  onOpenImage?: () => void
}

export function ResultCell({ value, row, columnType, config, onOpenImage }: ResultCellProps) {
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
      const thumbnail = (
        <img
          src={image.src}
          alt={image.alt}
          title={onOpenImage ? undefined : image.title}
          width={image.width}
          height={image.height}
          className="max-h-16 w-auto"
        />
      )
      return (
        <TableCell data-veodyn-part="table-cell" className="px-3 py-1.5">
          {onOpenImage ? (
            <IconButton
              tooltip="Enlarge"
              aria-label={`Enlarge ${image.title || image.alt || 'image'}`}
              variant="ghost"
              className="h-auto cursor-zoom-in p-0"
              onClick={onOpenImage}
            >
              {thumbnail}
            </IconButton>
          ) : (
            thumbnail
          )}
        </TableCell>
      )
    }
  }

  return (
    <TableCell data-veodyn-part="table-cell" className="max-w-[300px] truncate px-3 py-1.5 whitespace-nowrap">{text()}</TableCell>
  )
}
