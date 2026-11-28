import { expect, test, type Page } from '@playwright/test'
import { ACTIVE, SAME_COL, authorHeatmap, boxShadow } from './heatmap-interaction-helpers'

async function resolvedToken(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.position = 'absolute'
    probe.style.visibility = 'hidden'
    probe.style.color = `var(${name})`
    document.body.appendChild(probe)
    const resolved = getComputedStyle(probe).color
    probe.remove()
    return resolved
  }, token)
}

test('a theme change repaints the cells, and actually flips a cell whose ink crossover moves', async ({ page }) => {
  await authorHeatmap(page)
  const activeCell = page.getByLabel(ACTIVE, { exact: true })
  await expect(activeCell).toBeVisible()
  const sameColCell = page.getByLabel(SAME_COL, { exact: true })

  const lightCard = await resolvedToken(page, '--card')
  const lightForeground = await resolvedToken(page, '--foreground')
  expect(lightCard).not.toBe(lightForeground)

  const lightBackground = await activeCell.evaluate((el) => getComputedStyle(el).backgroundColor)
  const lightInk = await sameColCell.evaluate((el) => getComputedStyle(el).color)
  expect(lightInk).toBe(lightCard)

  await page.evaluate(() => document.documentElement.classList.add('dark'))
  const darkCard = await resolvedToken(page, '--card')
  const darkForeground = await resolvedToken(page, '--foreground')
  expect(darkCard).not.toBe(darkForeground)

  await expect
    .poll(() => activeCell.evaluate((el) => getComputedStyle(el).backgroundColor))
    .not.toBe(lightBackground)
  await expect.poll(() => sameColCell.evaluate((el) => getComputedStyle(el).color)).toBe(darkForeground)

  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await expect
    .poll(() => activeCell.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe(lightBackground)
  await expect.poll(() => sameColCell.evaluate((el) => getComputedStyle(el).color)).toBe(lightInk)
})

test('a viewport resize closes the tooltip without dropping the focus ring', async ({ page }) => {
  await authorHeatmap(page)
  await page.mouse.move(0, 0)
  const activeCell = page.getByLabel(ACTIVE, { exact: true })
  await activeCell.focus()
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveText(ACTIVE)
  expect(await boxShadow(activeCell)).not.toBe('none')

  const before = page.viewportSize()
  if (!before) throw new Error('[heatmap-interaction] no viewport size')
  await page.setViewportSize({ width: before.width - 220, height: before.height - 120 })

  await expect(tooltip).toHaveCount(0)
  await expect(activeCell).toBeFocused()
  expect(await boxShadow(activeCell)).not.toBe('none')
})
