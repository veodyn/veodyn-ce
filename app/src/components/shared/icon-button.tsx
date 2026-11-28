'use client'

import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

type TooltipSide = ComponentProps<typeof TooltipContent>['side']

interface IconButtonProps extends ComponentProps<typeof Button> {
  tooltip: ReactNode
  side?: TooltipSide
}

export function IconButton({ tooltip, side = 'top', children, ...props }: IconButtonProps) {
  const label = props['aria-label'] ?? (typeof tooltip === 'string' ? tooltip : undefined)
  return (
    <Tooltip>
      <TooltipTrigger render={<Button {...props} aria-label={label} />}>{children}</TooltipTrigger>
      <TooltipContent side={side}>{tooltip}</TooltipContent>
    </Tooltip>
  )
}
