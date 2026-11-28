import { expect, test } from '@playwright/test'
import {
  ACTIVE,
  CELL_LABEL_RE,
  NEXT_COLUMN,
  NEXT_ROW,
  SAME_COL,
  SAME_ROW,
  UNRELATED,
  activeElementLabel,
  authorHeatmap,
  boxShadow,
} from './heatmap-interaction-helpers'
import { TOOLTIP_HALF_WIDTH } from '../packages/viz/src/components/visualizations/use-heatmap-tooltip'

test('heatmap cell: reachable, correctly named, positioned, and highlighted, all measured for real', async ({
  page,
}) => {
  await authorHeatmap(page)
  const activeCell = page.getByLabel(ACTIVE, { exact: true })
  await expect(activeCell).toBeVisible()

  await expect(page.getByRole('gridcell', { name: ACTIVE, exact: true })).toHaveCount(1)
  await expect(activeCell).toHaveAccessibleName(ACTIVE)
  await expect(page.getByRole('grid')).toBeVisible()
  expect(await activeCell.getAttribute('role')).toBe('gridcell')

  let reachedCell: string | null = null
  for (let i = 0; i < 10 && !reachedCell; i++) {
    await page.keyboard.press('Tab')
    const label = await activeElementLabel(page)
    reachedCell = label && CELL_LABEL_RE.test(label) ? label : null
  }
  expect(reachedCell).toBe(ACTIVE)

  const tabbableCells = page.locator('[role="gridcell"][tabindex="0"]')
  await expect(tabbableCells).toHaveCount(1)
  await expect(tabbableCells.first()).toHaveAccessibleName(ACTIVE)

  await page.keyboard.press('ArrowRight')
  expect(await activeElementLabel(page)).toBe(NEXT_COLUMN)
  await expect(tabbableCells).toHaveCount(1)
  await expect(page.getByLabel(NEXT_COLUMN, { exact: true })).toHaveAttribute('tabindex', '0')
  await expect(activeCell).toHaveAttribute('tabindex', '-1')

  await page.keyboard.press('ArrowDown')
  expect(await activeElementLabel(page)).toBe(NEXT_ROW)
  await expect(tabbableCells).toHaveCount(1)

  await page.keyboard.press('Tab')
  const leftLabel = await activeElementLabel(page)
  expect(leftLabel === null || !CELL_LABEL_RE.test(leftLabel)).toBe(true)

  await page.keyboard.press('Shift+Tab')
  expect(await activeElementLabel(page)).toBe(NEXT_ROW)

  await activeCell.focus()
  expect(await activeElementLabel(page)).toBe(ACTIVE)

  const tooltip = page.locator('[role="tooltip"]')
  await expect(tooltip).toHaveText(ACTIVE)
  await expect(tooltip).toHaveAttribute('aria-hidden', 'true')

  const sameRowCell = page.getByLabel(SAME_ROW, { exact: true })
  const sameColCell = page.getByLabel(SAME_COL, { exact: true })
  const unrelatedCell = page.getByLabel(UNRELATED, { exact: true })

  const activeShadowFocused = await boxShadow(activeCell)
  const sameRowShadowFocused = await boxShadow(sameRowCell)
  const sameColShadowFocused = await boxShadow(sameColCell)
  const unrelatedShadowFocused = await boxShadow(unrelatedCell)

  expect(activeShadowFocused).not.toBe('none')
  expect(sameRowShadowFocused).not.toBe('none')
  expect(sameColShadowFocused).not.toBe('none')
  expect(unrelatedShadowFocused).toBe('none')
  expect(activeShadowFocused).not.toBe(sameRowShadowFocused)
  expect(sameRowShadowFocused).toBe(sameColShadowFocused)

  const viewport = page.viewportSize()
  if (!viewport) throw new Error('[heatmap-interaction] no viewport size')
  const tooltipBox = await tooltip.boundingBox()
  if (!tooltipBox) throw new Error('[heatmap-interaction] tooltip had no box')
  expect(tooltipBox.width, JSON.stringify(tooltipBox)).toBeGreaterThan(0)
  expect(tooltipBox.height, JSON.stringify(tooltipBox)).toBeGreaterThan(0)
  expect(tooltipBox.width).toBeLessThanOrEqual(2 * TOOLTIP_HALF_WIDTH)
  expect(tooltipBox.x).toBeGreaterThanOrEqual(0)
  expect(tooltipBox.y).toBeGreaterThanOrEqual(0)
  expect(tooltipBox.x + tooltipBox.width).toBeLessThanOrEqual(viewport.width)
  expect(tooltipBox.y + tooltipBox.height).toBeLessThanOrEqual(viewport.height)

  await page.keyboard.press('ArrowRight')
  const nextCell = page.getByLabel(NEXT_COLUMN, { exact: true })
  await expect(nextCell).toBeFocused()
  await expect(tooltip).not.toHaveText(ACTIVE)
  await expect(tooltip).toHaveText(NEXT_COLUMN)
  expect(await boxShadow(activeCell)).not.toBe(activeShadowFocused)
  expect(await boxShadow(nextCell)).toBe(activeShadowFocused)
  expect(await boxShadow(sameRowCell)).toBe(sameRowShadowFocused)

  await page.keyboard.press('Tab')
  await expect(tooltip).toHaveCount(0)

  await activeCell.hover()
  await expect(tooltip).toHaveText(ACTIVE)
  expect(await boxShadow(activeCell)).toBe(activeShadowFocused)
  expect(await boxShadow(sameColCell)).toBe(sameColShadowFocused)
  expect(await boxShadow(unrelatedCell)).toBe('none')

  await unrelatedCell.hover()
  await expect(tooltip).toHaveText(UNRELATED)
  expect(await boxShadow(activeCell)).toBe('none')
})
