'use client'

import { useApplyTheme, useThemePreference } from '@/hooks/use-theme-preference'
import { ThemeScopeProvider, type ThemeScope } from '@veodyn/viz/components/theme/theme-scope'

export function ThemeProvider({
  force,
  children,
}: {
  force?: ThemeScope
  children: React.ReactNode
}) {
  const { resolved } = useThemePreference()
  const scope = force ?? resolved

  useApplyTheme(scope)

  return (
    <ThemeScopeProvider scope={scope}>
      <div data-theme={scope} className="contents">
        {children}
      </div>
    </ThemeScopeProvider>
  )
}
