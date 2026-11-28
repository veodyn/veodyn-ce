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

async function xAxisLabels(page: Page): Promise<string[]> {
  const chart = page.locator('.recharts-wrapper').first()
  const labels = await chart.locator('.recharts-xAxis-tick-labels text').allTextContents()
  return labels.map((label) => label.replace(/\s+/g, ''))
}

async function chooseFormat(page: Page, label: RegExp, option: string) {
  await page.getByLabel(label).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test('a chart axis follows the display format an operator saves', async ({ page }) => {
  await ensureAuthed(page)

  await page.goto('/dashboards/1')
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()
  const beforeSave = await xAxisLabels(page)

  expect(beforeSave.some((label) => /^02\/\d{2}$/.test(label))).toBe(true)

  await page.goto('/settings')
  await page.getByRole('tab', { name: /formats/i }).click()
  await chooseFormat(page, /date format/i, 'DD/MM/YYYY')
  await chooseFormat(page, /time format/i, '12h (hh:mm AM/PM)')
  await page.getByRole('button', { name: /^save$/i }).click()
  await expect(page.getByText(/settings saved/i)).toBeVisible()

  await page.getByRole('link', { name: /^dashboards$/i }).first().click()
  await page.getByRole('link', { name: /transportation overview/i }).first().click()
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()

  await expect
    .poll(async () => (await xAxisLabels(page)).some((label) => /^\d{2}\/02$/.test(label)), {
      timeout: 15_000,
    })
    .toBe(true)

  const afterSave = await xAxisLabels(page)
  expect(afterSave.some((label) => /^02\/\d{2}$/.test(label))).toBe(false)
  expect(afterSave).toContain('2026')
})
