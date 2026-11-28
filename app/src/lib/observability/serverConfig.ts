import { config } from '@/lib/config'
import { env } from '@/lib/env'
import type { TelemetryClientConfig } from './telemetryConfig'

export function telemetryClientConfig(): TelemetryClientConfig {
  return {
    key: env.POSTHOG_KEY,
    host: env.POSTHOG_HOST,
    release: env.APP_VERSION,
    commit: env.APP_COMMIT,
    org: config.brand.name,
    disabled: env.DISABLE_TELEMETRY,
    consoleForwarding: env.TELEMETRY_CONSOLE_FORWARDING,
  }
}
