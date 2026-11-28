'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useThemePreference } from '@/hooks/use-theme-preference'
import { THEME_PREFERENCES, isThemePreference, type ThemePreference } from '@/lib/theme-preference'
import { cn } from '@/lib/utils'

const THEME_OPTIONS: Record<ThemePreference, { label: string; icon: typeof Sun }> = {
  light: { label: 'Light', icon: Sun },
  dark: { label: 'Dark', icon: Moon },
  system: { label: 'System', icon: Monitor },
}

export function ThemeToggle({ collapsed = false }: { collapsed?: boolean }) {
  const { preference, setPreference } = useThemePreference()
  const current = THEME_OPTIONS[preference]
  const CurrentIcon = current.icon

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Theme"
            title={collapsed ? `Theme: ${current.label}` : undefined}
            className={cn(
              'w-full gap-3 text-muted-foreground hover:text-foreground',
              collapsed ? 'justify-center px-0' : 'justify-start px-3'
            )}
          />
        }
      >
        <CurrentIcon className="h-4 w-4 shrink-0" />
        <span className={collapsed ? 'sr-only' : undefined}>Theme: {current.label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[150px]">
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(next) => {
            if (isThemePreference(next)) setPreference(next)
          }}
        >
          {THEME_PREFERENCES.map((value) => {
            const option = THEME_OPTIONS[value]
            const OptionIcon = option.icon
            return (
              <DropdownMenuRadioItem key={value} value={value} className="gap-2">
                <OptionIcon className="h-4 w-4 shrink-0" />
                {option.label}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
