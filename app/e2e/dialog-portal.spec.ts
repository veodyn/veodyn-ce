import { expect, test } from '@playwright/test'
import { addHeatmapToDashboard, authorTallHeatmap, openExpandedWidgetDialog } from './heatmap-interaction-helpers'

test("a dialog opened from a dashboard widget covers the viewport, not the widget's transformed box", async ({
  page,
}) => {
  await authorTallHeatmap(page)
  await addHeatmapToDashboard(page)

  const widget = page.locator('.react-grid-item').filter({ has: page.locator('[role="grid"]') })
  const widgetBox = await widget.boundingBox()
  expect(widgetBox).not.toBeNull()

  const dialog = await openExpandedWidgetDialog(page)
  await expect(dialog).toBeVisible()

  const box = await dialog.boundingBox()
  const viewport = page.viewportSize()
  expect(box).not.toBeNull()
  expect(viewport).not.toBeNull()

  const viewportCenterX = (viewport?.width ?? 0) / 2
  const viewportCenterY = (viewport?.height ?? 0) / 2
  const dialogCenterX = (box?.x ?? 0) + (box?.width ?? 0) / 2
  const dialogCenterY = (box?.y ?? 0) + (box?.height ?? 0) / 2
  expect(Math.abs(dialogCenterX - viewportCenterX)).toBeLessThan((viewport?.width ?? 0) * 0.05)
  expect(Math.abs(dialogCenterY - viewportCenterY)).toBeLessThan((viewport?.height ?? 0) * 0.05)

  expect(box?.width ?? 0).toBeGreaterThan((viewport?.width ?? 0) * 0.8)
  expect(box?.width ?? 0).toBeGreaterThan((widgetBox?.width ?? 0) * 1.5)
})
