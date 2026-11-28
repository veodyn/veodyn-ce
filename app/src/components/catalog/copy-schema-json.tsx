'use client'

import { IconButton } from '@/components/shared/icon-button'
import { CopyIcon, CopyStatus, copyTooltip } from '@/components/shared/copy-status'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import type { DatasetColumn } from '@/types/catalog'

export function CopySchemaJson({ schema }: { schema: DatasetColumn[] }) {
  const { status, copy } = useCopyToClipboard()

  const handleCopy = () => {
    const asJson = schema.map((column) => ({
      name: column.name,
      type: column.type,
      ...(column.description ? { description: column.description } : {}),
    }))
    return copy(JSON.stringify(asJson, null, 2))
  }

  return (
    <>
      <IconButton
        tooltip={copyTooltip(status, 'Copy schema as JSON')}
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleCopy}
      >
        <CopyIcon status={status} className="h-3.5 w-3.5" />
      </IconButton>
      <CopyStatus status={status} />
    </>
  )
}
