'use client'

import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ListLoadErrorProps {
  noun: string
  onRetry?: () => void
}

export function ListLoadError({ noun, onRetry }: ListLoadErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 p-8 text-center"
    >
      <AlertCircle className="h-10 w-10 text-destructive opacity-70" />
      <div className="text-sm text-muted-foreground">
        Could not load {noun}. The request was refused or did not come back, so
        this list is not showing what exists.
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}
