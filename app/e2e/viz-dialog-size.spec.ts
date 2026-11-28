import { expect, test } from '@playwright/test'

test('the visualization dialog holds its size across chart types', async ({ page }) => {
  await page.setViewportSize({ width: 1293, height: 891 })
  await page.goto('/queries/1')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Add visualization' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()

  await dialog.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'Chart', exact: true }).click()

  const chartType = dialog.getByRole('combobox').nth(1)
  const heights: number[] = []
  for (const type of ['Line', 'Bar', 'Pie', 'Scatter', 'Area']) {
    await chartType.click()
    await page.getByRole('option', { name: type, exact: true }).click()
    await expect(chartType).toContainText(type, { ignoreCase: true })
    const box = await dialog.boundingBox()
    heights.push(Math.round(box?.height ?? 0))
  }

  expect(new Set(heights).size, `dialog resized across chart types: ${heights.join(', ')}`).toBe(1)
})
