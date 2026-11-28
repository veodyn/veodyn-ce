import { expect, test } from '@playwright/test'
import {
  activeElementLabel,
  armScrollCounter,
  authorTallHeatmap,
  authorWideHeatmap,
  boxShadow,
  gridScroller,
  scrollCount,
  waitForScrollProcessed,
} from './heatmap-interaction-helpers'

const POINTER_PARK = { x: 0, y: 0 }

const SMALL_SCROLL = 12

test('a real scroll of the grid own overflow-auto wrapper closes the tooltip and keeps the focus ring', async ({
  page,
}) => {
  await authorWideHeatmap(page)
  await page.mouse.move(POINTER_PARK.x, POINTER_PARK.y)
  const scroller = gridScroller(page)

  const box = await scroller.evaluate((el) => ({
    clientWidth: el.clientWidth,
    scrollWidth: el.scrollWidth,
    overflowX: getComputedStyle(el).overflowX,
  }))
  expect(box.overflowX, JSON.stringify(box)).toBe('auto')
  expect(box.scrollWidth, JSON.stringify(box)).toBeGreaterThan(box.clientWidth + 200)

  const first = page.locator('[role="gridcell"]').first()
  const label = await first.getAttribute('aria-label')
  expect(label).not.toBeNull()
  await first.focus()
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveText(label as string)
  expect(await boxShadow(first)).not.toBe('none')

  await armScrollCounter(page)
  const since = await scrollCount(page)
  await scroller.evaluate((el, amount) => {
    el.scrollLeft = amount
  }, SMALL_SCROLL)
  await waitForScrollProcessed(page, since)

  await expect(tooltip).toHaveCount(0)
  await expect(first).toBeFocused()
  expect(await boxShadow(first)).not.toBe('none')
})

test('a genuine scroll still closes the tooltip after an arrow press that scrolled nothing', async ({ page }) => {
  await authorWideHeatmap(page)
  await page.mouse.move(POINTER_PARK.x, POINTER_PARK.y)
  const scroller = gridScroller(page)
  const cells = page.locator('[role="gridcell"]')
  await cells.first().focus()
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveCount(1)

  await armScrollCounter(page)
  await page.keyboard.press('ArrowRight')
  const label = await activeElementLabel(page)
  expect(label).not.toBeNull()
  await expect(tooltip).toHaveText(label as string)

  expect(await scroller.evaluate((el) => el.scrollLeft)).toBe(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(await scrollCount(page)).toBe(0)

  const since = await scrollCount(page)
  await scroller.evaluate((el) => {
    el.scrollLeft = 200
  })
  await waitForScrollProcessed(page, since)

  await expect(tooltip).toHaveCount(0)
  const moved = page.getByLabel(label as string, { exact: true })
  await expect(moved).toBeFocused()
  expect(await boxShadow(moved)).not.toBe('none')
})

test('arrowing to an off-screen cell scrolls it into view, and the tooltip follows it there', async ({ page }) => {
  await authorTallHeatmap(page)
  await page.mouse.move(POINTER_PARK.x, POINTER_PARK.y)

  const scroller = gridScroller(page)
  const box = await scroller.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }))
  expect(box.scrollHeight, JSON.stringify(box)).toBeGreaterThan(box.clientHeight + 400)

  const cells = page.locator('[role="gridcell"]')
  await cells.first().focus()
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveCount(1)
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0)

  await armScrollCounter(page)
  const since = await scrollCount(page)
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('ArrowDown')
  }
  await waitForScrollProcessed(page, since)

  const scrolled = await scroller.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(0)

  const label = await activeElementLabel(page)
  expect(label).not.toBeNull()
  await expect(tooltip).toHaveText(label as string)

  const geometry = await page.evaluate(() => {
    const cell = (document.activeElement as HTMLElement).getBoundingClientRect()
    const tip = (document.querySelector('[role="tooltip"]') as HTMLElement).getBoundingClientRect()
    return {
      cell: { top: cell.top, bottom: cell.bottom, left: cell.left, right: cell.right },
      tip: { top: tip.top, bottom: tip.bottom, left: tip.left, right: tip.right },
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
    }
  })
  const seen = JSON.stringify(geometry)

  const cellHeight = geometry.cell.bottom - geometry.cell.top
  const onScreen = Math.min(geometry.cell.bottom, geometry.innerHeight) - Math.max(geometry.cell.top, 0)
  expect(onScreen / cellHeight, seen).toBeGreaterThan(0.9)

  const gap = Math.min(
    Math.abs(geometry.cell.top - geometry.tip.bottom),
    Math.abs(geometry.tip.top - geometry.cell.bottom)
  )
  expect(gap, seen).toBeLessThanOrEqual(24)
  expect(geometry.tip.top, seen).toBeGreaterThanOrEqual(0)
  expect(geometry.tip.bottom, seen).toBeLessThanOrEqual(geometry.innerHeight)
  expect(geometry.tip.left, seen).toBeGreaterThanOrEqual(0)
  expect(geometry.tip.right, seen).toBeLessThanOrEqual(geometry.innerWidth)
})

test('a pointer resting over the grid never takes the focus ring off the focused cell', async ({ page }) => {
  await authorWideHeatmap(page)
  const scroller = gridScroller(page)
  const cells = page.locator('[role="gridcell"]')

  const focused = cells.nth(0)
  const hovered = cells.nth(35)
  await focused.focus()
  await expect(focused).toBeFocused()
  await hovered.hover()

  await expect(focused).toBeFocused()
  expect(await boxShadow(focused)).not.toBe('none')

  await armScrollCounter(page)
  const since = await scrollCount(page)
  await scroller.evaluate((el) => {
    el.scrollLeft = 200
  })
  await waitForScrollProcessed(page, since)

  await expect(focused).toBeFocused()
  expect(await boxShadow(focused)).not.toBe('none')
})
