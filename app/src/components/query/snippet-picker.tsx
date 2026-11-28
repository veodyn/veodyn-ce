'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useConfig } from '@/components/config/config-provider'
import { useQuerySnippets } from '@/hooks/use-query-snippets'

export function SnippetPicker({ onInsert }: { onInsert: (text: string) => void }) {
  const { features } = useConfig()
  const { data: snippets } = useQuerySnippets()

  if (!features.query_snippets) return null

  return (
    <div className="border-t p-3">
      <div className="mb-2 text-xs font-medium text-muted-foreground">Snippets</div>
      {snippets && snippets.length > 0 ? (
        <div className="max-h-48 space-y-0.5 overflow-y-auto">
          {snippets.map((snippet) => (
            <Button
              key={snippet.id}
              type="button"
              variant="ghost"
              onClick={() => onInsert(snippet.snippet)}
              className="h-auto w-full flex-col items-start gap-0 px-1.5 py-1 font-normal"
            >
              <span className="font-mono text-xs">{snippet.trigger}</span>
              {snippet.description && (
                <span className="w-full truncate text-left text-xs text-muted-foreground">
                  {snippet.description}
                </span>
              )}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No snippets yet.{' '}
          <Link href="/query-snippets" className="text-primary hover:underline">
            Create one
          </Link>
          .
        </p>
      )}
    </div>
  )
}
