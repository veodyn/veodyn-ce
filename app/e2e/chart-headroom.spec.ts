import { expect, test, type Page } from '@playwright/test'

const PEAK_HEIGHT = 1 / 1.2

const TOLERANCE = 0.02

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

async function peakHeight(page: Page, markSelector: string): Promise<number> {
  const chart = page.locator('.recharts-wrapper', { has: page.locator(markSelector) }).first()
  const grid = await chart.locator('.recharts-cartesian-grid').first().boundingBox()
  const marks = await chart.locator(markSelector).all()
  const boxes = (await Promise.all(marks.map((mark) => mark.boundingBox()))).filter((box) => box != null)

  if (!grid || boxes.length === 0) {
    throw new Error(`[chart-headroom] no box for ${!grid ? '.recharts-cartesian-grid' : markSelector}`)
  }

  const highest = Math.min(...boxes.map((box) => box.y))
  return (grid.y + grid.height - highest) / grid.height
}

test('a line chart leaves a fifth of the plot free above its highest point', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/dashboards/1')
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()

  const height = await peakHeight(page, '.recharts-line-curve')
  expect(Math.abs(height - PEAK_HEIGHT)).toBeLessThan(TOLERANCE)
})

test('an area chart leaves the same share free, so the two read on the same footing', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/dashboards/1')
  await expect(page.locator('.recharts-area-area').first()).toBeVisible()

  const height = await peakHeight(page, '.recharts-area-area')
  expect(Math.abs(height - PEAK_HEIGHT)).toBeLessThan(TOLERANCE)
})
