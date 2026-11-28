import { expect, test, type Page } from '@playwright/test'

const EMBEDS = [
  { query: 1, viz: 1, type: 'TABLE', drawn: 'table' },
  { query: 1, viz: 2, type: 'CHART', drawn: 'svg' },
  { query: 3, viz: 16, type: 'MAP', drawn: 'canvas' },
  { query: 5, viz: 10, type: 'COUNTER', drawn: 'text' },
] as const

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

for (const embed of EMBEDS) {
  test(`the ${embed.type} embed opens and draws something`, async ({ page }) => {
    await ensureAuthed(page)
    await page.goto(`/embed/query/${embed.query}/visualization/${embed.viz}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByText(/Unsupported visualization type/)).toHaveCount(0)
    await expect(page.getByText('No data available')).toHaveCount(0)
    await expect(page.getByText('Loading...')).toHaveCount(0)

    if (embed.drawn === 'text') {
      await expect(page.locator('body')).toContainText(/\d/)
      return
    }

    if (embed.type === 'TABLE') {
      expect(await page.locator('table tbody tr').count()).toBeGreaterThan(0)
    }

    const box = await page.locator(embed.drawn).first().boundingBox()
    if (!box) throw new Error(`[embed] ${embed.type} rendered no ${embed.drawn}`)
    expect(box.width).toBeGreaterThan(200)
    expect(box.height).toBeGreaterThan(100)
  })
}

test('an embed renders bare, without the app shell', async ({ page }) => {
  await ensureAuthed(page)
  await page.goto('/embed/query/1/visualization/2')
  await page.waitForLoadState('networkidle')

  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Data Catalog' })).toHaveCount(0)
})

test('an embed stays light even for a reader who chose dark', async ({ page }) => {
  await ensureAuthed(page)
  await page.addInitScript(() => window.localStorage.setItem('veodyn.theme', 'dark'))

  await page.goto('/embed/query/3/visualization/16')
  await page.waitForLoadState('networkidle')

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
