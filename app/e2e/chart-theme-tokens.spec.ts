import { expect, test, type Page } from '@playwright/test'

const LIGHT_COLUMN = ['#485EA7', '#2B7E4E', '#A37AC7', '#3570A2', '#89435E', '#BF8A32', '#1D9999', '#B25630']
const DARK_COLUMN = ['#4A61AA', '#2B7E4E', '#754998', '#4D8FC8', '#A05771', '#BF861D', '#1D9999', '#B55933']

const LIGHT_HEXES_DISTINCT_FROM_DARK = LIGHT_COLUMN.filter((hex, i) => hex !== DARK_COLUMN[i])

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

function rgbToHex(rgb: string): string {
  const match = rgb.match(/rgba?\(([^)]+)\)/)
  if (!match) {
    throw new Error(`[chart-theme-tokens] not an rgb() value: ${rgb}`)
  }
  const [r, g, b] = match[1].split(',').map((part) => Number.parseFloat(part.trim()))
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

async function readChartVars(page: Page, selector: string): Promise<string[]> {
  return page.evaluate(
    ({ selector: sel, count }) => {
      const el = document.querySelector(sel)
      if (!el) return []
      const cs = getComputedStyle(el)
      return Array.from({ length: count }, (_, i) => cs.getPropertyValue(`--chart-${i + 1}`).trim().toUpperCase())
    },
    { selector, count: LIGHT_COLUMN.length }
  )
}

async function readDistinctPaintedFills(page: Page, selector: string): Promise<string[]> {
  const fills = await page.evaluate(
    (sel) => Array.from(document.querySelectorAll(sel)).map((el) => getComputedStyle(el).fill),
    selector
  )
  return Array.from(new Set(fills.map(rgbToHex)))
}

test('light :root chart tokens match the validated light column', async ({ page }) => {
  await ensureAuthed(page)
  const vars = await readChartVars(page, 'html')
  expect(vars).toEqual(LIGHT_COLUMN)
})

test('dark .dark chart tokens match the validated dark column, on both dark-mode mechanisms', async ({ page }) => {
  await ensureAuthed(page)

  await page.goto('/wall')
  await page.waitForLoadState('networkidle')

  await expect(page.locator('html.dark')).toHaveCount(1)
  const fromDocumentElement = await readChartVars(page, 'html')
  expect(fromDocumentElement).toEqual(DARK_COLUMN)

  await expect(page.locator('[data-theme="dark"].dark')).toHaveCount(1)
  const fromThemeProviderDiv = await readChartVars(page, '[data-theme="dark"].dark')
  expect(fromThemeProviderDiv).toEqual(DARK_COLUMN)
})

test('a painted chart mark reads a light-column color in light mode', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/dashboards/1')

  await expect(page.getByText('AQI Trend')).toBeVisible()

  await expect
    .poll(() => readDistinctPaintedFills(page, '.recharts-area-area'), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(LIGHT_COLUMN.slice(0, 4)))
})

test('a painted chart mark reads a dark-column color in dark mode, not the light one', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/present/1')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('html.dark')).toHaveCount(1)

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: /incidents by day/i, level: 2 })).toBeVisible()

  const seriesMarks = '.recharts-rectangle:not(.recharts-reference-area-rect)'
  await expect
    .poll(() => readDistinctPaintedFills(page, seriesMarks), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(DARK_COLUMN.slice(0, 4)))

  const fills = await readDistinctPaintedFills(page, seriesMarks)
  const paintedALightOnlyColor = fills.some((fill) => LIGHT_HEXES_DISTINCT_FROM_DARK.includes(fill))
  expect(paintedALightOnlyColor).toBe(false)
})
