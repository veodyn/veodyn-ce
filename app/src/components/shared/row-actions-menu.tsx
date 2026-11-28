'use client'

import type { KeyboardEvent, MouseEvent } from 'react'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export interface RowAction {
  key: string
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
}

interface RowActionsMenuProps {
  label: string
  actions: RowAction[]
  align?: 'start' | 'end'
}

export function RowActionsMenu({ label, actions, align = 'end' }: RowActionsMenuProps) {
  if (actions.length === 0) return null

  const ordered = [...actions].sort(
    (a, b) => Number(a.destructive ?? false) - Number(b.destructive ?? false)
  )

  const swallow = (event: MouseEvent | KeyboardEvent) => event.stopPropagation()

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              aria-label={label}
              onClick={swallow}
              onKeyDown={swallow}
              render={<Button variant="ghost" size="icon-xs" />}
            />
          }
        >
          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
        </TooltipTrigger>
        <TooltipContent>Actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align={align} className="min-w-[160px]" onClick={swallow}>
        {ordered.map((action) => {
          const Icon = action.icon
          return (
            <DropdownMenuItem
              key={action.key}
              onClick={action.onSelect}
              variant={action.destructive ? 'destructive' : undefined}
            >
              <Icon className="h-3.5 w-3.5" />
              {action.label}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
