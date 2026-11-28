import { z } from 'zod'
import { mapProvidersSchema, withGoogleKey, type ClientMapProvider } from './config-maps.ts'
import { DEFAULT_PALETTE, DEFAULT_PALETTE_DARK } from '../../packages/viz/src/lib/chart-palette-default.ts'

export { DEFAULT_PALETTE, DEFAULT_PALETTE_DARK }

const HEX = /^#[0-9a-fA-F]{6}$/

const booleanish = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0']), z.literal(1), z.literal(0)])
  .transform((v) => v === true || v === 'true' || v === '1' || v === 1)

const hex = z.string().regex(HEX, 'must be a #rrggbb hex color')

export const CHART_SURFACE_LIGHT = '#FFFFFF'
export const CHART_SURFACE_DARK = '#12161F'

export const DEFAULT_ACCENT = '#475569'
export const DEFAULT_ACCENT_DARK = '#7FA9E0'

const aiSchema = z
  .object({
    enabled: booleanish.default(false),
    endpoint: z.string().url().nullable().default(null),
    chat: booleanish.default(false),
  })
  .strict()
  .prefault({})
  .refine((ai) => !ai.enabled || ai.endpoint !== null, {
    message: 'ai.endpoint is required when ai.enabled is true',
    path: ['endpoint'],
  })

export const DEFAULT_BRAND_NAME = 'Veodyn'
export const DEFAULT_BRAND_LOGO = '/images/veodyn-mark.svg'

export const veodynConfigSchema = z.object({
  brand: z
    .object({
      name: z.string().default(DEFAULT_BRAND_NAME),
      logo: z.string().nullable().default(null),
      help_url: z.string().url().nullable().default(null),
      docs_url: z.string().url().nullable().default(null),
    })
    .strict()
    .prefault({})
    .transform((brand) => ({
      ...brand,
      logo: brand.logo ?? (brand.name === DEFAULT_BRAND_NAME ? DEFAULT_BRAND_LOGO : null),
    })),
  theme: z
    .object({
      accent: hex.default(DEFAULT_ACCENT),
      chart_palette: z.array(hex).min(1).default(DEFAULT_PALETTE),
      fonts: z
        .object({
          display: z.string().default('Newsreader'),
          ui: z.string().default('Geist'),
          mono: z.string().default('Geist Mono'),
          source: z.enum(['external', 'bundled']).default('external'),
        })
        .strict()
        .prefault({}),
    })
    .strict()
    .prefault({}),
  domains: z
    .array(
      z
        .object({
          key: z.string(),
          label: z.string(),
          icon: z.string().optional(),
        })
        .strict()
    )
    .default([]),
  map: z
    .object({
      tile_url: z.string().url().default('https://demotiles.maplibre.org/style.json'),
      providers: mapProvidersSchema.optional(),
    })
    .strict()
    .prefault({}),
  assistant: z
    .object({
      widget_url: z.string().url().nullable().default(null),
      integration_id: z.string().nullable().default(null),
      sub_agent: z.string().nullable().default(null),
      title: z.string().nullable().default(null),
    })
    .strict()
    .prefault({}),
  ai: aiSchema,
  features: z
    .object({
      query_snippets: booleanish.default(false),
      query_drafts: booleanish.default(false),
    })
    .strict()
    .prefault({}),
  demo: z
    .object({
      personas: z
        .array(
          z
            .object({
              id: z.string().min(1),
              label: z.string().min(1),
              email: z.string().email(),
              description: z.string().nullable().default(null),
            })
            .strict()
        )
        .default([]),
    })
    .strict()
    .prefault({}),
  home: z
    .object({
      tagline: z.string().default('The data substrate for regional transportation.'),
    })
    .strict()
    .prefault({}),
  deployment: z
    .object({
      scale: z.enum(['node', 'hub']).default('node'),
    })
    .strict()
    .prefault({}),
  reports: z
    .object({
      require_separate_approver: booleanish.default(true),
    })
    .strict()
    .prefault({}),
  wall_mode: z
    .object({
      default_dashboard: z.string().nullable().default(null),
    })
    .strict()
    .prefault({}),
  visualizations: z
    .object({
      enabled: z.array(z.string()).nullable().default(null),
      audience: z.record(z.string(), z.enum(['analyst', 'internal'])).prefault({}),
    })
    .strict()
    .prefault({}),
  messages: z
    .object({
      enabled: booleanish.default(false),
    })
    .strict()
    .prefault({}),
  connectors: z
    .object({
      enabled: booleanish.default(false),
    })
    .strict()
    .prefault({}),
})
  .strict()
  .refine((config) => !config.connectors.enabled || config.messages.enabled, {
    message:
      'connectors.enabled requires messages.enabled: a connector is an outbound channel for a service message, and with messages off there is nothing to send through it',
    path: ['connectors', 'enabled'],
  })

export type VeodynConfig = z.infer<typeof veodynConfigSchema>

export type ClientConfig = Omit<VeodynConfig, 'ai' | 'map'> & {
  ai: { enabled: boolean }
  map: Omit<VeodynConfig['map'], 'providers'> & { providers?: ClientMapProvider[] }
}

export type DemoPersona = VeodynConfig['demo']['personas'][number]

export function usesSharedDemoAccounts(config: Pick<ClientConfig, 'demo'>): boolean {
  return config.demo.personas.length > 0
}

export interface ClientSecrets {
  googleMapsKey?: string
}

export function toClientConfig(config: VeodynConfig, secrets: ClientSecrets = {}): ClientConfig {
  const { ai, map, ...rest } = config
  const { providers, ...mapRest } = map
  return {
    ...rest,
    ai: { enabled: ai.enabled },
    map: providers ? { ...mapRest, providers: withGoogleKey(providers, secrets.googleMapsKey) } : mapRest,
  }
}

export const NEUTRAL_CONFIG: VeodynConfig = veodynConfigSchema.parse({})
