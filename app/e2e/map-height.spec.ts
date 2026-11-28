import { expect, test, type Page } from '@playwright/test'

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

test('a marker map fills its panel instead of collapsing', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/queries/3')

  await page.getByRole('tab', { name: 'Station Map' }).click()

  const map = page.locator('.maplibregl-map')
  await expect(map).toBeVisible()

  const box = await map.boundingBox()
  if (!box) throw new Error('[map-height] the map element has no box')

  expect(box.height).toBeGreaterThanOrEqual(300)

  const canvasBox = await map.locator('canvas').first().boundingBox()
  if (!canvasBox) throw new Error('[map-height] the map has no canvas')
  expect(Math.abs(canvasBox.height - box.height)).toBeLessThanOrEqual(2)
})
