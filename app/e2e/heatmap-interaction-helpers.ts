import { expect, type Locator, type Page } from '@playwright/test'
import { authorHeatmapOnQuery, configureHeatmapDialog } from './heatmap-authoring'

export async function boxShadow(locator: Locator): Promise<string> {
  return locator.evaluate((el) => getComputedStyle(el).boxShadow)
}

export const CELL_LABEL_RE = /: (-?\d+(\.\d+)?|no data)$/

export async function activeElementLabel(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
}

export function gridScroller(page: Page, scope = 'body'): Locator {
  return page.locator(scope).locator('[role="grid"]').locator('xpath=..')
}

interface ScrollProbeWindow extends Window {
  __heatmapScrolls: number
}

export async function armScrollCounter(page: Page) {
  await page.evaluate(() => {
    const probe = window as unknown as ScrollProbeWindow
    probe.__heatmapScrolls = 0
    window.addEventListener('scroll', () => { probe.__heatmapScrolls += 1 }, true)
  })
}

export async function scrollCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as ScrollProbeWindow).__heatmapScrolls)
}

export async function waitForScrollProcessed(page: Page, since: number) {
  await expect.poll(() => scrollCount(page)).toBeGreaterThan(since)
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  )
}

export const ACTIVE = 'Accident / Major: 36'
export const NEXT_COLUMN = 'Road Work / Major: no data'
export const NEXT_ROW = 'Road Work / Minor: 84'
export const SAME_ROW = 'Closure / Major: 12'
export const SAME_COL = 'Accident / Minor: 112'
export const UNRELATED = 'Road Work / Minor: 84'

export async function authorHeatmap(page: Page) {
  await authorHeatmapOnQuery(page, {
    queryId: 4,
    heading: 'Traffic Incidents This Week',
    x: 'category',
    y: 'severity',
    value: 'incident_count',
  })
}

export async function authorWideHeatmap(page: Page) {
  await authorHeatmapOnQuery(page, {
    queryId: 1,
    heading: 'Rail Network Daily Ridership',
    x: 'date',
    y: 'line',
    value: 'vehicle_count',
  })
}

export async function authorLongLabelHeatmap(page: Page) {
  await authorHeatmapOnQuery(page, {
    queryId: 8,
    heading: 'Weather & Temperature History',
    x: 'hour',
    y: 'condition',
    value: 'temp_f',
  })
}

export async function authorTallLongLabelHeatmap(page: Page) {
  await authorHeatmapOnQuery(page, {
    queryId: 8,
    heading: 'Weather & Temperature History',
    x: 'hour',
    y: 'humidity',
    value: 'temp_f',
  })
}

export async function authorTallHeatmap(page: Page) {
  await authorHeatmapOnQuery(page, {
    queryId: 1,
    heading: 'Rail Network Daily Ridership',
    x: 'line',
    y: 'date',
    value: 'vehicle_count',
  })
}

export async function addHeatmapToDashboard(page: Page) {
  await page.getByRole('link', { name: 'Dashboards', exact: true }).click()
  await page.getByRole('link', { name: /Transportation Overview/ }).click()
  await expect(page.getByRole('heading', { name: /Transportation Overview/ })).toBeVisible()

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: 'Widget', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('textbox').fill('Rail Network')
  await dialog.getByRole('button', { name: /Rail Network Daily Ridership/ }).first().click()
  await dialog.getByRole('button', { name: /Heatmap/ }).first().click()
  await expect(dialog).not.toBeVisible()

  await expect(page.locator('[role="grid"]')).toBeVisible()

  await page.evaluate(() => {
    const grid = document.querySelector('[role="grid"]') as HTMLElement
    grid.closest('.react-grid-item')?.scrollIntoView({ block: 'center' })
  })
}

export async function openExpandedWidgetDialog(page: Page) {
  const card = page.locator('.react-grid-item').filter({ has: page.locator('[role="grid"]') })
  await card.getByRole('button', { name: 'Expand' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[role="grid"]').waitFor()
  return dialog
}

export async function openHeatmapPreviewDialog(page: Page) {
  await configureHeatmapDialog(page, {
    queryId: 1,
    heading: 'Rail Network Daily Ridership',
    x: 'line',
    y: 'date',
    value: 'vehicle_count',
  })
  const dialog = page.getByRole('dialog')
  await dialog.locator('[role="grid"]').waitFor()
  return dialog
}
