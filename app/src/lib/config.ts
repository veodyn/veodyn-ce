import { readFileSync } from 'node:fs'
import { parse as parseYaml } from 'yaml'
import { deriveDarkColumn, effectivePalette, formatReport, validatePalette, CHART_PALETTE_SIZE } from '@veodyn/viz/lib/chart-palette'
import { CHART_SURFACE_DARK, CHART_SURFACE_LIGHT, veodynConfigSchema, type VeodynConfig } from '@/lib/config-schema'
import { dropUnkeyedGoogle } from '@/lib/config-maps'
import { warnOnHubWithoutEnterprise } from '@/lib/edition'
import { env } from '@/lib/env'

const CONFIG_PATH = process.env.VEODYN_CONFIG_PATH ?? 'veodyn.config.yaml'

function readConfigFile(path: string): Record<string, unknown> {
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw err
  }
  const parsed: unknown = parseYaml(raw)
  if (parsed === null || parsed === undefined) {
    const meaningful = raw.replace(/#.*$/gm, '').trim()
    if (meaningful === '') return {}
    throw new Error(
      `[config] ${path} exists but does not parse to a YAML mapping (object) at the root, got null`
    )
  }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      `[config] ${path} exists but does not parse to a YAML mapping (object) at the root, got ${
        Array.isArray(parsed) ? 'an array' : typeof parsed
      }`
    )
  }
  return parsed as Record<string, unknown>
}

function coerceEnvValue(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

const SKIP_ENV_KEYS = new Set([
  'VEODYN_CONFIG_PATH',
  'VEODYN_AI__KEY',
  'VEODYN_AI__TOKEN_SECRET',
  'VEODYN_MAPS__GOOGLE__KEY',
])

function isConfigOverride(key: string): boolean {
  return key.startsWith('VEODYN_') && key.includes('__') && !SKIP_ENV_KEYS.has(key)
}

export function applyEnvOverrides(
  base: Record<string, unknown>,
  env: NodeJS.ProcessEnv
): Record<string, unknown> {
  const out = structuredClone(base)
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || !isConfigOverride(key)) continue
    const path = key.slice('VEODYN_'.length).toLowerCase().split('__')
    let node = out as Record<string, unknown>
    for (let i = 0; i < path.length - 1; i++) {
      const seg = path[i]
      if (typeof node[seg] !== 'object' || node[seg] === null) node[seg] = {}
      node = node[seg] as Record<string, unknown>
    }
    node[path[path.length - 1]] = coerceEnvValue(value)
  }
  return out
}

function loadConfig(): VeodynConfig {
  const merged = applyEnvOverrides(readConfigFile(CONFIG_PATH), process.env)
  const parsed = veodynConfigSchema.safeParse(merged)
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`)
    throw new Error(`[config] invalid veodyn.config.yaml:\n${lines.join('\n')}`)
  }
  const providers = dropUnkeyedGoogle(parsed.data.map.providers, env.VEODYN_MAPS__GOOGLE__KEY, console.warn)
  return providers ? { ...parsed.data, map: { ...parsed.data.map, providers } } : parsed.data
}

export function warnOnPaletteDefects(palette: string[]): void {
  const effective = effectivePalette(palette, CHART_PALETTE_SIZE)

  let lightReport
  try {
    lightReport = validatePalette(effective, { mode: 'light', surface: CHART_SURFACE_LIGHT })
  } catch (err) {
    console.warn(
      `[config] theme.chart_palette could not be validated: ${(err as Error).message}. Charts will render, but the palette was not checked for accessibility.`
    )
    return
  }

  const darkReport = validatePalette(deriveDarkColumn(effective), {
    mode: 'dark',
    surface: CHART_SURFACE_DARK,
  })

  if (lightReport.ok && darkReport.ok) return

  const sections: string[] = []
  if (!lightReport.ok) {
    sections.push(`Light column (as configured):\n${formatReport(lightReport)}`)
  }
  if (!darkReport.ok) {
    sections.push(`Dark column (derived from theme.chart_palette):\n${formatReport(darkReport)}`)
  }

  console.warn(
    `[config] theme.chart_palette does not pass chart accessibility validation. Charts will still render with these colors.\n${sections.join('\n\n')}`
  )
}

export const config = loadConfig()
warnOnPaletteDefects(config.theme.chart_palette)
warnOnHubWithoutEnterprise(config.deployment.scale)
