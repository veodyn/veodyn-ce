import { featureList, type FeatureDescriptor } from '@/features'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'veodyn.theme'
export const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)'

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system'

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system']

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value)
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

const EMBED_FORCED_THEME: { pattern: RegExp; theme: ResolvedTheme } = {
  pattern: /^\/embed\//,
  theme: 'light',
}

function featureForcedThemeRules(
  registry?: Record<string, FeatureDescriptor>
): Array<{ pattern: RegExp; theme: ResolvedTheme }> {
  return featureList(registry)
    .flatMap((feature) => feature.routes)
    .filter((route) => route.forcedTheme !== undefined)
    .map((route) => ({ pattern: route.pattern, theme: route.forcedTheme as ResolvedTheme }))
}

function forcedThemeRules(
  registry?: Record<string, FeatureDescriptor>
): Array<{ pattern: RegExp; theme: ResolvedTheme }> {
  return [EMBED_FORCED_THEME, ...featureForcedThemeRules(registry)]
}

export function forcedTheme(pathname: string, registry?: Record<string, FeatureDescriptor>): ResolvedTheme | null {
  for (const rule of forcedThemeRules(registry)) {
    if (rule.pattern.test(pathname)) return rule.theme
  }
  return null
}

export function themeInitScript(registry?: Record<string, FeatureDescriptor>): string {
  const rules = forcedThemeRules(registry)
    .map((rule) => `[${rule.pattern.toString()},${JSON.stringify(rule.theme)}]`)
    .join(',')

  return (
    '(function(){try{' +
    `var f=[${rules}],t=null,i=0;` +
    'for(;i<f.length;i++){if(f[i][0].test(location.pathname)){t=f[i][1];break}}' +
    'if(!t){' +
    `var s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch(e){}` +
    'if(s==="light"||s==="dark"){t=s}' +
    `else if(window.matchMedia&&window.matchMedia(${JSON.stringify(DARK_MEDIA_QUERY)}).matches){t="dark"}` +
    'else{t="light"}' +
    '}' +
    'var e=document.documentElement;' +
    'e.classList.toggle("dark",t==="dark");' +
    'e.setAttribute("data-theme",t);' +
    '}catch(e){}})()'
  )
}
