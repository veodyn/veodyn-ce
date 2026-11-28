import { test, expect } from '@playwright/test'

test('the profile draws a local avatar and calls no third party', async ({ page }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const host = new URL(r.url()).hostname
    if (host !== 'localhost' && host !== '127.0.0.1') external.push(r.url())
  })

  await page.goto('/profile')
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: 'test-results/avatar-profile.png', fullPage: false })

  const avatar = page.getByTestId('user-avatar').first()
  await expect(avatar).toHaveText(/^[A-Z]{1,2}$/)

  expect(external).toEqual([])
  expect(await page.getByTestId('user-avatar').count()).toBeGreaterThan(0)
  expect(await page.locator('img[src*="gravatar"]').count()).toBe(0)
})
