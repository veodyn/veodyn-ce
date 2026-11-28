'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { InputWithCopy } from '@/components/shared/input-with-copy'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/shared/toast-provider'
import { useRegenerateQueryApiKey } from '@/hooks/use-queries'
import { publicLinkUrl, queryResultsApiPath } from '@/lib/public-links'

interface ApiKeyDialogProps {
  open: boolean
  onClose: () => void
  queryId: number
  apiKey: string | undefined
}

export function ApiKeyDialog({ open, onClose, queryId, apiKey }: ApiKeyDialogProps) {
  const [confirming, setConfirming] = useState(false)
  const toast = useToast()
  const regenerate = useRegenerateQueryApiKey()

  const handleRegenerate = () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    regenerate.mutate(queryId, {
      onSuccess: () => toast.success('API key regenerated. Any URL using the old key has stopped working.'),
      onError: () =>
        toast.error('Could not regenerate the key. You must own this query, or be an admin.'),
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Query API Key</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto">
          {apiKey ? (
            <>
              <InputWithCopy label="API Key" value={apiKey} />
              <InputWithCopy
                label="Results in JSON format"
                value={publicLinkUrl(queryResultsApiPath(queryId, apiKey, 'json'))}
              />
              <InputWithCopy
                label="Results in CSV format"
                value={publicLinkUrl(queryResultsApiPath(queryId, apiKey, 'csv'))}
              />
              <p className="text-xs text-muted-foreground">
                These URLs return this query&apos;s latest results to anyone holding the key,
                with no sign-in: paste one into a browser, curl, or a spreadsheet importer.
              </p>
              <div className="flex justify-end">
                <Button
                  variant="destructive"
                  onClick={handleRegenerate}
                  disabled={regenerate.isPending}
                >
                  {confirming ? 'Click again to confirm' : 'Regenerate'}
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              This query has no API key. Save the query and reload; if it still has
              none, your Redash instance does not issue per-query keys.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
