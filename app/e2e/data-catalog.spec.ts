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

test('dataset catalog to query smoke (demo scenario b)', async ({ page }) => {
  await ensureAuthed(page)

  await page.goto('/data')
  await expect(page.getByRole('heading', { name: 'Data Catalog' })).toBeVisible()

  const firstCard = page.locator('a[href^="/data/dataset/"]').first()
  const datasetName = await firstCard.getByRole('heading', { level: 3 }).innerText()
  await firstCard.click()

  await expect(page).toHaveURL(/\/data\/dataset\//)
  await expect(page.getByRole('heading', { name: datasetName, level: 1 })).toBeVisible()

  await page.getByRole('button', { name: /query this dataset/i }).click()

  await expect(page).toHaveURL(/\/queries\//)
  const editorSurface = page.locator('#query-editor-container')
  const executeControl = page.getByRole('button', { name: /execute/i })
  const refreshControl = page.getByRole('button', { name: 'Refresh', exact: true })
  await expect(editorSurface.or(executeControl).or(refreshControl).first()).toBeVisible()
})
