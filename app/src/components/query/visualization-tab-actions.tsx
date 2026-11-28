'use client'

import { MoreVertical, Pencil, ScreenShare, Trash2 } from 'lucide-react'
import type { MockVisualization } from '@/lib/mock-data'
import { AskAboutThis } from '@/components/chat/ask-about-this'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/shared/icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface VisualizationTabActionsProps {
  viz: MockVisualization
  queryId: number
  canModify: boolean
  canDelete: boolean
  onEdit: () => void
  onPublish: () => void
  onDelete: () => void
  isDirty?: boolean
}

export function VisualizationTabActions({
  viz,
  queryId,
  canModify,
  canDelete,
  onEdit,
  onPublish,
  onDelete,
  isDirty = false,
}: VisualizationTabActionsProps) {
  return (
    <>
      {canModify && (
        <IconButton
          tooltip="Edit visualization"
          aria-label={`Edit ${viz.name}`}
          variant="ghost"
          size="icon-xs"
          className="-ml-1"
          onClick={onEdit}
        >
          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
        </IconButton>
      )}
      <IconButton
        tooltip="Publish to a screen"
        aria-label={`Publish ${viz.name}`}
        variant="ghost"
        size="icon-xs"
        className={canModify ? undefined : '-ml-1'}
        onClick={onPublish}
      >
        <ScreenShare className="h-3.5 w-3.5 text-muted-foreground" />
      </IconButton>
      <AskAboutThis
        subject={{ kind: 'visualization', queryId, visualizationId: viz.id }}
        label={viz.name}
        variant="ghost"
        size="icon-xs"
        isDirty={isDirty}
      />
      {canDelete && (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  aria-label={`More options for ${viz.name}`}
                  render={<Button variant="ghost" size="icon-xs" />}
                />
              }
            >
              <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
            </TooltipTrigger>
            <TooltipContent>More options</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="start" className="min-w-[120px]">
            <DropdownMenuItem onClick={onDelete} variant="destructive">
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  )
}
