import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ANONYMOUS_SCREENS,
  AUTHED_SCREENS,
  FORBIDDEN_ON_SCREEN,
  NEUTRAL_PACK_PROOF,
} from './docs-screens'

const OUT_DIR = join(__dirname, '..', '..', 'docs', 'static', 'img', 'screenshots')

const SURFACE_TIMEOUT = 60_000

const PAINT_SETTLE_MS = 1200

const DRIVEN_SCREENS = ['chart-editor', 'visual-builder', 'kpi-new-source']

const PACK_SCREENS = ['admin-managed-datasets', 'managed-dataset-records']

async function capture(page: Page, name: string) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(PAINT_SETTLE_MS)

  const lines = (await page.locator('body').innerText())
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const hits = FORBIDDEN_ON_SCREEN.filter((pattern) =>
    lines.some((line) => pattern.test(line))
  ).map(String)
  expect(hits, `${name} renders customer-identifying text under the neutral pack`).toEqual([])

  expect(lines, `${name} captured a 404, so this route needs the composed tree`).not.toContain(
    'This page could not be found.'
  )

  await page.screenshot({ path: join(OUT_DIR, `${name}.png`), animations: 'disabled' })
}

async function ensureAuthed(page: Page) {
  await page.goto('/')
  const email = page.getByRole('textbox', { name: /email/i })

  if (await email.isVisible().catch(() => false)) {
    await email.fill('admin@example.com')
    await page.getByLabel(/password/i).fill('mock')
    await page.getByRole('button', { name: /sign in/i }).click()
  }

  await page.waitForLoadState('networkidle')
}

test.beforeAll(() => {
  mkdirSync(OUT_DIR, { recursive: true })
})

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await ensureAuthed(page)
  })

  test('the build is serving the neutral pack', async ({ page }) => {
    await page.goto('/dashboards')
    await expect(page.getByText(NEUTRAL_PACK_PROOF).first()).toBeVisible({
      timeout: SURFACE_TIMEOUT,
    })
  })

  for (const screen of AUTHED_SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.goto(screen.path)
      await capture(page, screen.name)
    })
  }

  test('chart-editor', async ({ page }) => {
    await page.goto('/dashboards/1')
    await page.waitForLoadState('networkidle')
    const pencil = page.getByRole('button', { name: 'Edit visualization' }).first()
    await expect(pencil).toBeVisible({ timeout: SURFACE_TIMEOUT })
    await pencil.click()
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: SURFACE_TIMEOUT })
    await capture(page, 'chart-editor')
  })

  test('kpi-new-source', async ({ page }) => {
    await page.goto('/kpis/new')
    const kind = page.getByRole('combobox', { name: 'Source type' })
    await expect(kind).toBeVisible({ timeout: SURFACE_TIMEOUT })
    await kind.click()
    await page.getByRole('option', { name: 'Capture', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Capture' })).toBeVisible({
      timeout: SURFACE_TIMEOUT,
    })
    await capture(page, 'kpi-new-source')
  })

  test('visual-builder', async ({ page }) => {
    await page.goto('/queries/new')
    const authoring = page.getByRole('tablist', { name: 'Authoring mode' })
    await expect(authoring).toBeVisible({ timeout: SURFACE_TIMEOUT })
    await authoring.getByRole('tab', { name: 'Visual' }).click()
    await expect(page.getByRole('region', { name: 'Visualization' })).toBeVisible({
      timeout: SURFACE_TIMEOUT,
    })
    await capture(page, 'visual-builder')
  })
})

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  for (const screen of ANONYMOUS_SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.goto(screen.path)
      await capture(page, screen.name)
    })
  }
})

test('every documented image is accounted for', () => {
  const onDisk = new Set(
    readdirSync(OUT_DIR)
      .filter((file) => file.endsWith('.png'))
      .map((file) => file.replace(/\.png$/, ''))
  )
  const expected = [...AUTHED_SCREENS, ...ANONYMOUS_SCREENS]
    .map((screen) => screen.name)
    .concat(DRIVEN_SCREENS)
    .concat(PACK_SCREENS)

  expect(expected.length).toBe(55)
  expect(expected.filter((name) => !onDisk.has(name))).toEqual([])
  expect([...onDisk].filter((name) => !expected.includes(name))).toEqual([])

  const DOCS_DIR = join(__dirname, '..', '..', 'docs', 'docs')
  const prose = readdirSync(DOCS_DIR, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md'))
    .map((file) => readFileSync(join(DOCS_DIR, file), 'utf8'))
    .join('\n')
  expect(PACK_SCREENS.filter((name) => !prose.includes(`${name}.png`))).toEqual([])
})
