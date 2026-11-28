import { defineConfig, devices } from '@playwright/test'

const PORT = process.env.PLAYWRIGHT_SCREENSHOT_PORT || '3102'
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './e2e-docs',
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  use: {
    baseURL: BASE_URL,
    ...devices['Desktop Chrome'],
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  },
  webServer: {
    command: `pnpm build && pnpm exec next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 900_000,
    env: {
      NEXT_PUBLIC_REDASH_URL: '',
      NEXT_PUBLIC_VEODYN_PLUGINS: 'example',
      VEODYN_CONFIG_PATH: 'e2e-docs/docs-capture.config.yaml',
      VEODYN_AI__ENABLED: 'true',
      VEODYN_AI__ENDPOINT: 'https://ai.example.invalid',
    },
  },
})
