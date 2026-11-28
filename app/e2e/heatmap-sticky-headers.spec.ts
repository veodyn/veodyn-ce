import { expect, test } from '@playwright/test'
import { authorHeatmap, authorTallHeatmap, authorWideHeatmap, gridScroller } from './heatmap-interaction-helpers'
import { EPSILON, measure, MIN_SCROLL, scrollTo } from './heatmap-sticky-helpers'
import { ROW_HEADER_MIN_WIDTH } from '../packages/viz/src/components/visualizations/heatmap-grid-chrome'

const ROW_HEADER_FLOOR_PX = parseFloat(ROW_HEADER_MIN_WIDTH) * 16

test('the row header column stays at the left edge while the cell beside it scrolls away', async ({ page }) => {
  await authorWideHeatmap(page)
  const before = await measure(page)
  const seenBefore = JSON.stringify(before)

  expect(before.overflowX, seenBefore).toBe('auto')
  expect(before.scrollerCanScrollX, seenBefore).toBe(true)
  expect(before.scrollLeft, seenBefore).toBe(0)
  expect(before.firstCell.left, seenBefore).toBeGreaterThanOrEqual(before.rowHeader.right - EPSILON)
  expect(before.firstCell.left - before.rowHeader.right, seenBefore).toBeLessThan(8)

  const scrolled = await scrollTo(page, 'scrollLeft')
  const after = await measure(page)
  const seen = JSON.stringify({ before, after, scrolled })

  expect(scrolled, seen).toBeGreaterThanOrEqual(MIN_SCROLL)
  expect(before.firstCell.left - after.firstCell.left, seen).toBeGreaterThanOrEqual(scrolled - EPSILON)

  expect(Math.abs(after.rowHeader.left - before.rowHeader.left), seen).toBeLessThanOrEqual(EPSILON)
  expect(Math.abs(after.rowHeader.left - after.scroller.left), seen).toBeLessThanOrEqual(EPSILON)

  expect(after.firstCell.right, seen).toBeLessThan(after.rowHeader.left)

  expect(after.rowHeaderOnTop, seen).toBe(true)

  expect(after.rowHeaderText, seen).not.toBe('')
  expect(after.rowHeaderClipped, seen).toBe(false)

  expect(after.rowHeaderAlpha, seen).toBe(1)
  expect(after.cornerAlpha, seen).toBe(1)
})

test('the row header gutter holds its floor on a narrow grid, which costs a short label some width', async ({
  page,
}) => {
  await authorHeatmap(page)
  const before = await measure(page)
  const seen = JSON.stringify(before)

  expect(before.scrollerCanScrollX, seen).toBe(false)

  const intrinsic = await page.locator('[role="rowheader"]').first().evaluate((el) => {
    const probe = el.cloneNode(true) as HTMLElement
    probe.style.position = 'fixed'
    probe.style.left = '-9999px'
    probe.style.width = 'auto'
    probe.style.overflow = 'visible'
    document.body.appendChild(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  })

  expect(before.rowHeaderClipped, seen).toBe(false)
  expect(before.rowHeaderWidth, JSON.stringify({ seen, intrinsic })).toBeCloseTo(ROW_HEADER_FLOOR_PX, 1)
  expect(intrinsic, JSON.stringify({ seen, intrinsic })).toBeLessThan(ROW_HEADER_FLOOR_PX)
})

test('the row header gutter grows past its floor for a label that needs more', async ({ page }) => {
  await authorTallHeatmap(page)
  const before = await measure(page)
  const seen = JSON.stringify(before)

  expect(before.rowHeaderWidth, seen).toBeGreaterThan(ROW_HEADER_FLOOR_PX)
  expect(before.rowHeaderClipped, seen).toBe(false)
  expect(before.rowHeaderText, seen).not.toBe('')
})

test('the column header row stays at the top edge while the cell beneath it scrolls away', async ({ page }) => {
  await authorTallHeatmap(page)
  const before = await measure(page)
  const seenBefore = JSON.stringify(before)

  expect(before.overflowY, seenBefore).toBe('auto')
  expect(before.scrollerCanScrollY, seenBefore).toBe(true)
  expect(before.scrollTop, seenBefore).toBe(0)
  expect(before.firstCell.top, seenBefore).toBeGreaterThanOrEqual(before.columnHeader.bottom - EPSILON)
  expect(before.firstCell.top - before.columnHeader.bottom, seenBefore).toBeLessThan(8)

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

test('the corner cell holds both edges at once when the grid scrolls diagonally', async ({ page }) => {
  await authorWideHeatmap(page)
  const scroller = gridScroller(page)

  await scroller.evaluate((el) => {
    el.style.maxHeight = '160px'
  })

  const before = await measure(page)
  expect(before.scrollerCanScrollX, JSON.stringify(before)).toBe(true)
  expect(before.scrollerCanScrollY, JSON.stringify(before)).toBe(true)

  const scrolledX = await scrollTo(page, 'scrollLeft')
  const scrolledY = await scrollTo(page, 'scrollTop')
  const after = await measure(page)
  const seen = JSON.stringify({ before, after, scrolledX, scrolledY })

  expect(scrolledX, seen).toBeGreaterThanOrEqual(MIN_SCROLL)
  expect(scrolledY, seen).toBeGreaterThan(0)
  expect(Math.abs(after.corner.left - after.scroller.left), seen).toBeLessThanOrEqual(EPSILON)
  expect(Math.abs(after.corner.top - after.scroller.top), seen).toBeLessThanOrEqual(EPSILON)
  expect(before.firstCell.left - after.firstCell.left, seen).toBeGreaterThanOrEqual(scrolledX - EPSILON)
  expect(before.firstCell.top - after.firstCell.top, seen).toBeGreaterThanOrEqual(scrolledY - EPSILON)

  const cornerOnTop = await page.evaluate(() => {
    const grid = document.querySelector('[role="grid"]') as HTMLElement
    const corner = grid.querySelectorAll<HTMLElement>('[role="columnheader"]')[0]
    const r = corner.getBoundingClientRect()
    const at = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
    return at != null && (at === corner || corner.contains(at))
  })
  expect(cornerOnTop, seen).toBe(true)
})
