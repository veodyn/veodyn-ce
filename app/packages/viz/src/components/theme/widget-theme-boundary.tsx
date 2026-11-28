'use client'

import { ThemeScopeProvider, useThemeScope } from './theme-scope'
import { resolveWidgetTheme, type WidgetTheme } from '../../lib/widget-theme'
import { themeTokens } from '../../lib/widget-theme-palette'

export interface WidgetThemeBoundaryProps {
  theme: WidgetTheme
  visualizationType?: string
  children: React.ReactNode
}

export function WidgetThemeBoundary({ theme, visualizationType, children }: WidgetThemeBoundaryProps) {
  const partProps = visualizationType
    ? { 'data-veodyn-part': 'visualization', 'data-veodyn-type': visualizationType }
    : {}
  const appTheme = useThemeScope()
  const resolved = resolveWidgetTheme(theme, appTheme)

  if (theme === 'auto') {
    return (
      <div data-theme={resolved} className="contents" {...partProps}>
        {children}
      </div>
    )
  }

  return (
    <ThemeScopeProvider scope={resolved}>
      <div
        {...partProps}
        data-theme={resolved}
        className={
          resolved === 'dark'
            ? 'dark h-full w-full bg-background text-foreground'
            : 'h-full w-full bg-background text-foreground'
        }
        style={themeTokens(resolved) as React.CSSProperties}
      >
        {children}
      </div>
    </ThemeScopeProvider>
  )
}
