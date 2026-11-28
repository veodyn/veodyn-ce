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

const SCREENS = [
  { name: 'home', path: '/' },
  { name: 'queries-list', path: '/queries' },
  { name: 'dashboards-list', path: '/dashboards' },
]

test('golden-path baseline screenshots', async ({ page }) => {
  await ensureAuthed(page)

  for (const screen of SCREENS) {
    await page.goto(screen.path)
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveScreenshot(`${screen.name}.png`, {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    })
  }
})
