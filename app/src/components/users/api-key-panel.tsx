'use client'

import { useId, useState } from 'react'
import { Eye, EyeOff, RefreshCw } from 'lucide-react'

import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { useRegenerateApiKey } from '@/hooks/use-profile'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { CopyIcon, copyTooltip } from '@/components/shared/copy-status'
import { IconButton } from '@/components/shared/icon-button'
import { useToast } from '@/components/shared/toast-provider'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { RedashUserDetail } from './user-detail-types'

interface ApiKeyPanelProps {
  userId: string
  apiKey: string
  canRegenerate: boolean
  onRegenerated: (user: RedashUserDetail) => void
}

export function ApiKeyPanel({ userId, apiKey, canRegenerate, onRegenerated }: ApiKeyPanelProps) {
  const toast = useToast()
  const regenerate = useRegenerateApiKey(Number(userId))
  const labelId = useId()
  const [showApiKey, setShowApiKey] = useState(false)
  const { status: copyStatus, copy } = useCopyToClipboard()
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false)

  const handleRegenerateApiKey = async () => {
    try {
      onRegenerated(await regenerate.mutateAsync())
      toast.success('API key regenerated')
    } catch {
      toast.error('Failed to regenerate API key')
    } finally {
      setConfirmingRegenerate(false)
    }
  }

  const handleCopyApiKey = async () => {
    if (!apiKey) return
    if (await copy(apiKey)) {
      toast.success('API key copied')
    } else {
      toast.error('Could not copy the API key')
    }
  }

  return (
    <div>
      <Label id={labelId} className="text-xs text-muted-foreground block mb-1">
        API Key
      </Label>
      <div className="flex max-w-xl items-center gap-2 mt-1">
        <div
          role="group"
          aria-labelledby={labelId}
          className="flex-1 flex items-center gap-0 rounded-md border bg-muted"
        >
          <code className="flex-1 px-3 py-2 font-mono text-xs text-muted-foreground truncate">
            {showApiKey ? apiKey : '•'.repeat(20)}
          </code>
          <IconButton
            tooltip={showApiKey ? 'Hide API key' : 'Show API key'}
            variant="ghost"
            size="icon"
            onClick={() => setShowApiKey(!showApiKey)}
            className="rounded-none border-l-border text-muted-foreground"
          >
            {showApiKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </IconButton>
          <IconButton
            tooltip={copyTooltip(copyStatus, 'Copy API key')}
            aria-label="Copy API key"
            variant="ghost"
            size="icon"
            onClick={handleCopyApiKey}
            className="rounded-none rounded-r-md border-l-border text-muted-foreground"
          >
            <CopyIcon status={copyStatus} className="size-3.5" />
          </IconButton>
        </div>
        {canRegenerate && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmingRegenerate(true)}
            className="shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmingRegenerate}
        onOpenChange={setConfirmingRegenerate}
        title="Regenerate API key?"
        description="The old key stops working immediately. Anything already using it, a script or an MCP connection, has to be given the new one."
        confirmLabel="Regenerate"
        isPending={regenerate.isPending}
        onConfirm={handleRegenerateApiKey}
      />
    </div>
  )
}
