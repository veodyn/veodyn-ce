'use client'

import { useState } from 'react'
import Link from 'next/link'
import { X, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tagHref } from '@/lib/search/url'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/shared/icon-button'
import { TagSuggestInput } from '@/components/shared/tag-suggest-input'
import {
  normalizeTag,
  resolveTagCandidate,
  visibleTags,
  type TagCandidate,
  type TagSuggestion,
} from '@/lib/tags'

interface TagsControlProps {
  tags: string[]
  onChange?: (tags: string[]) => void
  className?: string
  editable?: boolean
  suggestions?: TagSuggestion[]
}

const CHIP =
  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs'

export function TagsControl({
  tags,
  onChange,
  className,
  editable = false,
  suggestions,
}: TagsControlProps) {
  const [isAdding, setIsAdding] = useState(false)

  const shown = visibleTags(tags)

  const handleAdd = (candidate: TagCandidate) => {
    const tag = resolveTagCandidate(candidate)
    const key = normalizeTag(tag)
    if (key && !tags.some((t) => normalizeTag(t) === key)) {
      onChange?.([...tags, tag])
    }
    setIsAdding(false)
  }

  const handleRemove = (tag: string) => {
    onChange?.(tags.filter((t) => t !== tag))
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {shown.map((tag) =>
        editable && onChange ? (
          <span key={tag} className={CHIP}>
            {tag}
            <IconButton
              tooltip="Remove tag"
              aria-label={`Remove tag ${tag}`}
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleRemove(tag)}
              className="size-3 hover:text-destructive"
            >
              <X className="h-3 w-3" />
            </IconButton>
          </span>
        ) : (
          <Link
            key={tag}
            href={tagHref(tag)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Search for everything tagged ${tag}`}
            className={cn(CHIP, 'transition-colors hover:bg-primary/20')}
          >
            {tag}
          </Link>
        )
      )}
      {editable && onChange && (
        isAdding ? (
          <TagSuggestInput
            suggestions={suggestions}
            existing={tags}
            onSubmit={handleAdd}
            onDismiss={() => setIsAdding(false)}
          />
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setIsAdding(true)}
            className="gap-0.5 text-muted-foreground"
          >
            <Plus className="h-3 w-3" />
            Add Tag
          </Button>
        )
      )}
    </div>
  )
}
