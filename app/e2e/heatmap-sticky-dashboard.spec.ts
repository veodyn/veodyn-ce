import { expect, test } from '@playwright/test'
import { addHeatmapToDashboard, authorTallHeatmap } from './heatmap-interaction-helpers'
import { EPSILON, measure, MIN_SCROLL, scrollTo } from './heatmap-sticky-helpers'
import { GRID_MIN_HEIGHT } from '../packages/viz/src/components/visualizations/heatmap-grid-chrome'

const GRID_FLOOR_REM = GRID_MIN_HEIGHT.match(/\[([\d.]+)rem\]/)?.[1]
if (!GRID_FLOOR_REM) {
  throw new Error(`[heatmap-sticky] could not read a rem floor out of GRID_MIN_HEIGHT: ${GRID_MIN_HEIGHT}`)
}
const GRID_FLOOR_PX = parseFloat(GRID_FLOOR_REM) * 16

test('inside a dashboard widget the grid takes its bound from the widget, and exactly one element scrolls', async ({
  page,
}) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)

  const before = await measure(page)
  const seen = JSON.stringify(before)

  const host = before.verticalScrollers.find((s) => s.label !== 'renderer')
  expect(host, seen).toBeDefined()
  const viewportHeight = page.viewportSize()?.height ?? 0
  expect(viewportHeight, seen).toBeGreaterThan(0)
  expect(host?.height ?? 0, seen).toBeLessThan(0.7 * viewportHeight)

  const scrolling = before.verticalScrollers.filter((s) => s.scrolls)
  expect(scrolling.map((s) => s.label), seen).toEqual(['renderer'])

  expect(before.scrollerHeight, seen).toBeLessThanOrEqual(host?.height ?? 0)
  expect(before.scrollerCanScrollY, seen).toBe(true)
  expect(before.scrollerHeight, seen).toBeGreaterThan(GRID_FLOOR_PX)
})

test('a widget dragged to its minimum height keeps the grid readable instead of collapsing it', async ({ page }) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)

  const card = page.locator('.react-grid-item').filter({ has: page.locator('[role="grid"]') })
  const handle = card.locator('.react-resizable-handle')
  const box = await handle.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y - 400, { steps: 12 })
  await page.mouse.up()
  await expect
    .poll(async () => {
      const g = await measure(page)
      return g.verticalScrollers.find((s) => s.label !== 'renderer')?.height ?? Infinity
    })
    .toBeLessThan(GRID_FLOOR_PX)

  const after = await measure(page)
  const seen = JSON.stringify(after)

  const host = after.verticalScrollers.find((s) => s.label !== 'renderer')
  expect(host, seen).toBeDefined()
  expect(host?.height ?? Infinity, seen).toBeLessThan(GRID_FLOOR_PX)

  expect(after.scrollerHeight, seen).toBeGreaterThanOrEqual(GRID_FLOOR_PX)
  expect(host?.scrolls, seen).toBe(true)

  const revealed = await page.evaluate(() => {
    const grid = document.querySelector('[role="grid"]') as HTMLElement
    const scroller = grid.parentElement as HTMLElement
    const isScroller = (el: HTMLElement) => {
      const oy = getComputedStyle(el).overflowY
      return (oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight
    }
    let hostEl: HTMLElement | null = scroller.parentElement
    while (hostEl && !isScroller(hostEl)) hostEl = hostEl.parentElement
    if (!hostEl) return null
    const beforeTop = scroller.getBoundingClientRect().top
    hostEl.scrollTop = hostEl.scrollHeight
    const rect = scroller.getBoundingClientRect()
    const hostRect = hostEl.getBoundingClientRect()
    return {
      movedBy: Math.round(beforeTop - rect.top),
      scrollTop: hostEl.scrollTop,
      visibleGridHeight: Math.round(Math.min(rect.bottom, hostRect.bottom) - Math.max(rect.top, hostRect.top)),
    }
  })
  expect(revealed, seen).not.toBeNull()
  expect(revealed?.movedBy ?? 0, JSON.stringify(revealed)).toBeGreaterThan(0)
  expect(revealed?.visibleGridHeight ?? 0, JSON.stringify(revealed)).toBeGreaterThan(0)
})

test('inside a dashboard widget the column header still holds the top edge while the cells scroll away', async ({
  page,
}) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)

  const before = await measure(page)
  const seenBefore = JSON.stringify(before)
  expect(before.scrollerCanScrollY, seenBefore).toBe(true)
  expect(before.scrollTop, seenBefore).toBe(0)
  expect(before.firstCell.top, seenBefore).toBeGreaterThanOrEqual(before.columnHeader.bottom - EPSILON)

  const scrolled = await scrollTo(page, 'scrollTop')
  const after = await measure(page)
  const seen = JSON.stringify({ before, after, scrolled })

  expect(scrolled, seen).toBeGreaterThanOrEqual(MIN_SCROLL)
  expect(before.firstCell.top - after.firstCell.top, seen).toBeGreaterThanOrEqual(scrolled - EPSILON)

  expect(Math.abs(after.columnHeader.top - before.columnHeader.top), seen).toBeLessThanOrEqual(EPSILON)
  expect(Math.abs(after.columnHeader.top - after.scroller.top), seen).toBeLessThanOrEqual(EPSILON)
  expect(after.firstCell.bottom, seen).toBeLessThan(after.columnHeader.top)
  expect(after.columnHeaderOnTop, seen).toBe(true)
  expect(after.columnHeaderAlpha, seen).toBe(1)
  expect(after.cornerAlpha, seen).toBe(1)
})
