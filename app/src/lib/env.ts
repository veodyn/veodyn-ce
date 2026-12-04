import { z } from 'zod'

const envSchema = z.object({
  REDASH_URL: z.string().default(''),
  REDASH_INTERNAL_API_KEY: z.string().default(''),
  REDASH_API_KEY: z.string().default(''),
  NEXT_PUBLIC_REDASH_URL: z.string().optional(),

  DEMO_LOGIN_PASSWORD: z.string().default(''),

  VEODYN_AI__KEY: z.string().default(''),
  VEODYN_AI__TOKEN_SECRET: z.string().default(''),

  VEODYN_MAPS__GOOGLE__KEY: z.string().default(''),
  VEODYN_MAP__TILE_URL: z.string().default('https://demotiles.maplibre.org/style.json'),

  VEODYN_CONFIG_PATH: z.string().default('veodyn.config.yaml'),

  CATALOG_API_URL: z.string().optional(),

  KPI_API_URL: z.string().optional(),
  REPORTS_API_URL: z.string().optional(),

  POSTHOG_KEY: z.string().default(''),
  POSTHOG_HOST: z.string().default(''),
  DISABLE_TELEMETRY: z
    .string()
    .default('')
    .transform((v) => v === 'true' || v === '1'),
  TELEMETRY_CONSOLE_FORWARDING: z
    .string()
    .default('')
    .transform((v) => v === 'true' || v === '1'),
  APP_COMMIT: z.string().default(''),
  APP_VERSION: z.string().default(''),
}) satisfies z.ZodType

export type Env = z.infer<typeof envSchema>

function loadEnv(): Env {
  const parsed = envSchema.safeParse({
    ...process.env,
    NEXT_PUBLIC_REDASH_URL: process.env.NEXT_PUBLIC_REDASH_URL,
  })
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`)
    throw new Error(`[env] invalid configuration:\n${lines.join('\n')}`)
  }
  return parsed.data
}

export const env = loadEnv()
