import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/queries/1')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Add visualization' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await dialog.getByLabel('Type').click()
  await page.getByRole('option', { name: 'Chart', exact: true }).click()
})

test('a new chart opens on a mapping that draws, not on every column unused', async ({ page }) => {
  const dialog = page.getByRole('dialog')

  await expect(dialog.getByLabel('Role for date')).toContainText('X Axis')
  await expect(dialog.getByLabel('Role for vehicle_count')).toContainText('Y Axis')
  await expect(dialog.getByLabel('Role for line')).toContainText('-- unused --')

  await dialog.getByLabel('Chart Type').click()
  await page.getByRole('option', { name: 'Bar', exact: true }).click()

  const plot = dialog.locator('.recharts-responsive-container')
  await expect(plot).toBeVisible()
  await expect
    .poll(async () => await plot.locator('.recharts-bar-rectangle').count())
    .toBeGreaterThan(0)
})

test('Save adds the visualization and selects its tab', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  const name = dialog.getByLabel('Name')
  await name.fill('Daily Vehicles')
  await dialog.getByRole('button', { name: 'Save' }).click()

  const tab = page.getByRole('tab', { name: 'Daily Vehicles' })
  await expect(tab).toBeVisible()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  const panel = page.getByRole('tabpanel').locator('.recharts-responsive-container')
  await expect(panel).toBeVisible()
  await expect.poll(async () => await panel.locator('.recharts-line, .recharts-bar').count()).toBeGreaterThan(0)
})
