import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

const REPEAT_BUDGET = 3

const seenShapes = new Map<string, number>()

function shapeOf(log: string): string {
  return log
    .replace(/["'`][^"'`]*["'`]/g, '_')
    .replace(/\b[A-Z][A-Za-z0-9]+\b/g, '_')
    .replace(/\d+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: process.env.CI ? 60_000 : 20_000,
    hookTimeout: process.env.CI ? 60_000 : 20_000,
    exclude: ['e2e/**', 'e2e-docs/**', 'e2e-viz-host/**', 'packages/*/fixtures/**', 'node_modules/**', '.next/**'],
    maxWorkers: process.env.CI ? 6 : undefined,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', 'packages/*/src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'packages/*/src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/types/generated/**',
        'src/test/**',
        'src/lib/mock-data/**',
        'src/**/*-fixtures.ts',
        'src/**/*-test-harness.ts',
      ],
      reporter: ['text-summary', 'text', 'cobertura'],
      reportsDirectory: './coverage',
    },
    env: { NEXT_PUBLIC_DEMO_PACK: 'neutral' },
    onConsoleLog(log) {
      const shape = shapeOf(log)
      const count = (seenShapes.get(shape) ?? 0) + 1
      seenShapes.set(shape, count)
      return count <= REPEAT_BUDGET ? undefined : false
    },
  },
})
