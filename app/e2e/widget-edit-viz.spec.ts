import { expect, test } from '@playwright/test'

test('a visualization saved from a widget redraws that widget', async ({ page }) => {
  await page.goto('/dashboards/2')
  await page.waitForLoadState('networkidle')

  const pencil = page.getByRole('button', { name: 'Edit visualization' }).nth(1)
  await expect(pencil).toBeVisible()
  await pencil.click()

  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await expect(dialog).toContainText('Every dashboard and report showing this visualization')

  await dialog.getByLabel('Name').fill('Availability grid')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByText('· Availability grid')).toBeVisible()
})
