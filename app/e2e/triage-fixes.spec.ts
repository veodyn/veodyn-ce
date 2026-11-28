import { test, expect } from '@playwright/test'

test.describe('triage fixes', () => {
  test('F-04: profile constrains its column and its tables', async ({ page }) => {
    await page.goto('/profile')
    await page.waitForLoadState('networkidle')

    const shell = page.locator('main > div').first()
    const box = await shell.boundingBox()
    if (!box) throw new Error('profile shell rendered no box')

    expect(await shell.evaluate((el) => getComputedStyle(el).maxWidth)).toBe('768px')
    expect(box.width).toBeLessThanOrEqual(768)

    const table = page.locator('table').first()
    if (await table.count()) {
      const tableBox = await table.boundingBox()
      if (tableBox) expect(tableBox.width).toBeLessThanOrEqual(768)
    }
  })

  test('F-04: the width does not change once the page resolves', async ({ page }) => {
    await page.goto('/profile')
    const shell = page.locator('main > div').first()
    const early = await shell.evaluate((el) => getComputedStyle(el).maxWidth)
    await page.waitForLoadState('networkidle')
    const settled = await shell.evaluate((el) => getComputedStyle(el).maxWidth)

    expect(early).toBe('768px')
    expect(settled).toBe('768px')
  })

  test('F-02: Home labels dataset freshness as Freshness, not Feeds', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const strip = page.locator('main')
    const subHeadings = await strip.locator('h3').allTextContents()
    expect(subHeadings).not.toContain('Feeds')

    if (subHeadings.some((h) => h === 'Freshness')) {
      await expect(strip.locator('a[href^="/data/dataset/"]').first()).toBeVisible()
    }
  })

  for (const c of [
    { route: '/destinations', filtered: /No destination matches that search/, unfiltered: /No alert destinations yet/ },
    { route: '/data-sources', filtered: /No data source matches that search/, unfiltered: /No data sources yet/ },
  ]) {
    test(`F-13: ${c.route} blames the filter, not the data`, async ({ page }) => {
      await page.goto(c.route)
      await expect(page.locator('[data-slot=card]').first()).toBeVisible({ timeout: 15000 })

      await page.getByPlaceholder(/Search by name or type/).fill('zzzz-no-such-thing')

      await expect(page.getByText(c.filtered)).toBeVisible()
      await expect(page.getByText(c.unfiltered)).toHaveCount(0)
      await expect(page.locator('[data-slot=card]')).toHaveCount(0)
    })
  }

  for (const c of [
    { route: '/queries', tab: 'My Queries', expect: /[?&]tab=my/ },
    { route: '/dashboards', tab: 'My Dashboards', expect: /[?&]tab=my/ },
  ]) {
    test(`F-06: ${c.route} tabs are real links and still navigate`, async ({ page }) => {
      await page.goto(c.route)
      const target = page.getByRole('tab', { name: c.tab })
      await expect(target).toBeVisible({ timeout: 15000 })

      expect(await target.evaluate((el) => el.tagName)).toBe('A')
      expect(await target.getAttribute('href')).toMatch(c.expect)

      await target.click()
      await expect(page).toHaveURL(c.expect)
      await expect(page.getByRole('tab', { name: c.tab })).toHaveAttribute('aria-selected', 'true')
    })
  }

  test('F-01: no KPI delta prints a long raw float', async ({ page }) => {
    await page.goto('/kpis')
    await page.waitForLoadState('networkidle')

    const body = await page.locator('main').innerText()
    expect(body).not.toMatch(/\d\.\d{5,}/)
  })
})
