import { expect, type Page } from '@playwright/test'

export async function ensureAuthed(page: Page) {
  await page.goto('/')
  const email = page.getByRole('textbox', { name: /email/i })

  if (await email.isVisible().catch(() => false)) {
    await email.fill('admin@example.com')
    await page.getByLabel(/password/i).fill('mock')
    await page.getByRole('button', { name: /sign in/i }).click()
  }

  await page.waitForLoadState('networkidle')
}

export interface HeatmapFixture {
  queryId: number
  heading: string
  x: string
  y: string
  value: string
}

export async function configureHeatmapDialog(page: Page, fixture: HeatmapFixture) {
  await ensureAuthed(page)
  await page.goto(`/queries/${fixture.queryId}`)
  await expect(page.getByRole('heading', { name: fixture.heading, level: 1 })).toBeVisible()

  await page.getByRole('button', { name: 'Add visualization' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'Heatmap' }).click()

  const mapColumn = async (column: string, role: string) => {
    const row = dialog.locator('div.flex.items-center.gap-2').filter({ hasText: column })
    await row.getByRole('combobox').click()
    await page.getByRole('option', { name: role }).click()
  }
  await mapColumn(fixture.x, 'X (columns)')
  await mapColumn(fixture.y, 'Y (rows)')
  await mapColumn(fixture.value, 'Value')
}

export async function authorHeatmapOnQuery(page: Page, fixture: HeatmapFixture) {
  await configureHeatmapDialog(page, fixture)
  const dialog = page.getByRole('dialog')

  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).not.toBeVisible()

  await page.getByRole('tab', { name: 'Heatmap' }).click()
}
