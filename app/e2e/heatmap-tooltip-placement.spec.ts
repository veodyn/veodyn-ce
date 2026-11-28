import { expect, test } from '@playwright/test'
import { authorLongLabelHeatmap, authorTallLongLabelHeatmap } from './heatmap-interaction-helpers'
import { TOOLTIP_HALF_WIDTH } from '../packages/viz/src/components/visualizations/use-heatmap-tooltip'

test('a long category label neither widens the tooltip past the clamp constant nor pushes it off screen', async ({
  page,
}) => {
  await authorLongLabelHeatmap(page)
  const cell = page.locator('[role="gridcell"]').first()
  const label = await cell.getAttribute('aria-label')
  expect(label).not.toBeNull()
  await cell.focus()
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveText(label as string)

  const naturalWidth = await tooltip.evaluate((el) => {
    const probe = el.cloneNode(true) as HTMLElement
    probe.style.maxWidth = 'none'
    probe.style.whiteSpace = 'nowrap'
    probe.style.left = '-9999px'
    probe.style.top = '0px'
    document.body.appendChild(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  })
  expect(naturalWidth).toBeGreaterThan(2 * TOOLTIP_HALF_WIDTH)

  const viewport = page.viewportSize()
  if (!viewport) throw new Error('[heatmap-interaction] no viewport size')
  const box = await tooltip.boundingBox()
  if (!box) throw new Error('[heatmap-interaction] tooltip had no box')
  const seen = JSON.stringify({ box, naturalWidth, label })
  expect(box.width, seen).toBeLessThanOrEqual(2 * TOOLTIP_HALF_WIDTH)
  expect(box.height, seen).toBeGreaterThan(0)
  expect(box.x, seen).toBeGreaterThanOrEqual(0)
  expect(box.y, seen).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, seen).toBeLessThanOrEqual(viewport.width)
  expect(box.y + box.height, seen).toBeLessThanOrEqual(viewport.height)
})

test('a two-line tooltip on a near-top cell is placed below it, not clipped off the top of the screen', async ({
  page,
}) => {
  await authorTallLongLabelHeatmap(page)

  await page.setViewportSize({ width: 1280, height: 300 })

  const scrollable = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }))
  expect(scrollable.scrollHeight, JSON.stringify(scrollable)).toBeGreaterThan(scrollable.clientHeight + 100)

  const CELL_INDEX = 500
  const TARGET_TOP = 55
  const cell = page.locator('[role="gridcell"]').nth(CELL_INDEX)
  const label = await cell.getAttribute('aria-label')
  expect(label).not.toBeNull()

  const placed = await page.evaluate(
    ({ index, target }) => {
      const grid = document.querySelector('[role="grid"]') as HTMLElement
      const scroller = grid.parentElement as HTMLElement
      window.scrollTo(0, document.documentElement.scrollHeight)
      const headerBottom = grid
        .querySelectorAll('[role="columnheader"]')[1]
        .getBoundingClientRect().bottom
      const el = document.querySelectorAll('[role="gridcell"]')[index] as HTMLElement
      scroller.scrollTop += el.getBoundingClientRect().top - target
      return { scrollerTop: scroller.getBoundingClientRect().top, headerBottom, scrollTop: scroller.scrollTop }
    },
    { index: CELL_INDEX, target: TARGET_TOP }
  )
  expect(TARGET_TOP, JSON.stringify(placed)).toBeGreaterThanOrEqual(placed.headerBottom)

  const rect = await cell.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height }
  })
  expect(rect.top, JSON.stringify(rect)).toBeGreaterThan(48)
  expect(rect.top, JSON.stringify(rect)).toBeLessThanOrEqual(70)

  await page.mouse.move(rect.left + rect.width / 2, rect.top + rect.height / 2)
  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveText(label as string)

  const box = await tooltip.boundingBox()
  if (!box) throw new Error('[heatmap-tooltip-placement] tooltip had no box')
  const seen = JSON.stringify({ rect, box })
  expect(box.height, seen).toBeGreaterThan(rect.top)
  expect(box.y, seen).toBeGreaterThanOrEqual(rect.bottom)
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('[heatmap-tooltip-placement] no viewport size')
  expect(box.y + box.height, seen).toBeLessThanOrEqual(viewport.height)
})
