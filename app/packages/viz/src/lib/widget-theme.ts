import type { ThemeScope } from '../components/theme/theme-scope'

export type WidgetTheme = 'auto' | 'light' | 'dark'

export const WIDGET_THEMES: readonly WidgetTheme[] = ['auto', 'light', 'dark']

export const DEFAULT_WIDGET_THEME: WidgetTheme = 'auto'

export const WIDGET_THEME_LABELS: Readonly<Record<WidgetTheme, string>> = {
  auto: 'Follow the reader',
  light: 'Always light',
  dark: 'Always dark',
}

export function isWidgetTheme(value: unknown): value is WidgetTheme {
  return typeof value === 'string' && (WIDGET_THEMES as readonly string[]).includes(value)
}

export function readWidgetTheme(options: unknown): WidgetTheme {
  if (options == null || typeof options !== 'object') return DEFAULT_WIDGET_THEME
  const value = (options as Record<string, unknown>).theme
  return isWidgetTheme(value) ? value : DEFAULT_WIDGET_THEME
}

export function resolveWidgetTheme(theme: WidgetTheme, appTheme: ThemeScope): ThemeScope {
  return theme === 'auto' ? appTheme : theme
}
