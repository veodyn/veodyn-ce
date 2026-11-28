import { expect, test } from '@playwright/test'
import {
  addHeatmapToDashboard,
  authorTallHeatmap,
  openExpandedWidgetDialog,
  openHeatmapPreviewDialog,
} from './heatmap-interaction-helpers'
import { EPSILON, measure, MIN_SCROLL, scrollTo } from './heatmap-sticky-helpers'

const DIALOG = '[role="dialog"]'

const VIEWPORT_HEIGHTS = [600, 660, 720, 900]
const VIEWPORT_WIDTH = 1280

const MIN_HOST_SHARE = 0.65

test('inside the expanded widget dialog only the grid scrolls, at every viewport height', async ({ page }) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)
  await openExpandedWidgetDialog(page)

  const seen: Record<number, unknown> = {}
  const broken: number[] = []
  for (const height of VIEWPORT_HEIGHTS) {
    await page.setViewportSize({ width: VIEWPORT_WIDTH, height })
    const geometry = await measure(page, DIALOG)
    const scrolling = geometry.verticalScrollers.filter((s) => s.scrolls).map((s) => s.label)
    const host = geometry.verticalScrollers.find((s) => s.label !== 'renderer')
    const share = host ? geometry.scrollerHeight / host.height : 0
    seen[height] = { scrolling, scrollerHeight: geometry.scrollerHeight, host, share: Number(share.toFixed(3)) }
    const oneScroller = scrolling.length === 1 && scrolling[0] === 'renderer'
    const boundedByHost = host != null && geometry.scrollerHeight <= host.height
    if (!host || !oneScroller || !boundedByHost || share < MIN_HOST_SHARE || !geometry.scrollerCanScrollY) {
      broken.push(height)
    }
  }
  expect(broken, JSON.stringify(seen, null, 1)).toEqual([])
})

test('the visualization preview dialog never clips the renderer, at every viewport height', async ({ page }) => {
  await openHeatmapPreviewDialog(page)

  const seen: Record<number, unknown> = {}
  const broken: number[] = []
  for (const height of VIEWPORT_HEIGHTS) {
    await page.setViewportSize({ width: VIEWPORT_WIDTH, height })
    const geometry = await page.evaluate(() => {
      const grid = document.querySelector('[role="dialog"] [role="grid"]') as HTMLElement
      const scroller = grid.parentElement as HTMLElement
      const renderRoot = scroller.closest('.flex.h-full') as HTMLElement
      const host = renderRoot?.parentElement as HTMLElement
      const column = host?.parentElement as HTMLElement
      const legend = renderRoot?.lastElementChild as HTMLElement
      const box = (el: HTMLElement | null): { top: number; bottom: number; height: number } | null => {
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }
      }
      return {
        column: column
          ? {
              cls: column.className.toString().slice(0, 40),
              overflowY: getComputedStyle(column).overflowY,
              overflows: column.scrollHeight > column.clientHeight + 1,
              top: Math.round(column.getBoundingClientRect().top),
              bottom: Math.round(column.getBoundingClientRect().bottom),
              height: Math.round(column.getBoundingClientRect().height),
            }
          : null,
        host: box(host),
        legend: box(legend),
        scrollerHeight: Math.round(scroller.getBoundingClientRect().height),
        scrollerCanScrollY: scroller.scrollHeight > scroller.clientHeight,
      }
    })
    const share = geometry.host && geometry.host.height > 0 ? geometry.scrollerHeight / geometry.host.height : 0
    seen[height] = { ...geometry, share: Number(share.toFixed(3)) }
    const legendInside =
      geometry.legend != null && geometry.column != null && geometry.legend.bottom <= geometry.column.bottom + 1
    if (
      geometry.column == null
      || geometry.host == null
      || geometry.column.overflowY === 'hidden'
      || geometry.column.overflows
      || !legendInside
      || !geometry.scrollerCanScrollY
      || share < MIN_HOST_SHARE
    ) {
      broken.push(height)
    }
  }
  expect(broken, JSON.stringify(seen, null, 1)).toEqual([])
})

test('inside the expanded widget dialog the column header holds the top edge while the cells scroll away', async ({
  page,
}) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)
  await openExpandedWidgetDialog(page)

  const before = await measure(page, DIALOG)
  const seenBefore = JSON.stringify(before)
  expect(before.scrollerCanScrollY, seenBefore).toBe(true)
  expect(before.scrollTop, seenBefore).toBe(0)
  expect(before.firstCell.top, seenBefore).toBeGreaterThanOrEqual(before.columnHeader.bottom - EPSILON)

  const scrolled = await scrollTo(page, 'scrollTop', DIALOG)
  const after = await measure(page, DIALOG)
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
