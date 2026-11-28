'use client'

import { cn } from '@/lib/utils'
import { IconButton } from '@/components/shared/icon-button'
import { CopyIcon, CopyStatus, copyTooltip } from '@/components/shared/copy-status'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'

interface CodeBlockProps {
  code: string
  language?: string
  className?: string
}

export function CodeBlock({ code, language = 'sql', className }: CodeBlockProps) {
  const { status, copy } = useCopyToClipboard()

  return (
    <div className={cn('relative group', className)}>
      <pre className="bg-muted rounded-md p-4 overflow-x-auto text-sm font-mono">
        <code data-language={language}>{code}</code>
      </pre>
      <IconButton
        tooltip={copyTooltip(status, 'Copy code')}
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => copy(code)}
        className="absolute top-2 right-2"
      >
        <CopyIcon status={status} className="h-3.5 w-3.5" />
      </IconButton>
      <CopyStatus status={status} />
    </div>
  )
}
