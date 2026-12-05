import { expect, test, type Locator, type Page } from '@playwright/test'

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

async function hoverUntilPopup(page: Page, map: Locator): Promise<string | null> {
  const box = await map.boundingBox()
  if (!box) throw new Error('[choropleth-map] the map element has no box')
  const popup = page.locator('.maplibregl-popup-content').first()
  for (let row = 2; row <= 8; row++) {
    for (let col = 1; col <= 19; col++) {
      await page.mouse.move(box.x + (box.width * col) / 20, box.y + (box.height * row) / 10)
      if (await popup.isVisible().catch(() => false)) return (await popup.innerText()).trim()
    }
  }
  return null
}

test.use({ colorScheme: 'light' })

test('a choropleth draws its regions on a real map and names the one under the pointer', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await ensureAuthed(page)
  await page.goto('/queries/12')
  await page.getByRole('tab', { name: 'Shipments by Country' }).click()

  const map = page.locator('.maplibregl-map')
  await expect(map).toBeVisible()
  await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible()
  await page.waitForLoadState('networkidle')

  await expect.poll(() => hoverUntilPopup(page, map), { timeout: 30_000 }).toMatch(/^[A-Z][\w .'-]+: /)
  expect(errors).toEqual([])
})
