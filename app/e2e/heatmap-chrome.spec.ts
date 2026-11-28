import { expect, test } from '@playwright/test'
import { authorTallHeatmap } from './heatmap-interaction-helpers'

test('the row-header gutter is padded, bounded, and wraps a long label', async ({ page }) => {
  await authorTallHeatmap(page)

  const grid = page.getByRole('grid')
  await expect(grid).toBeVisible()
  const header = grid.getByRole('rowheader').first()

  const padding = await header.evaluate((el) => {
    const style = getComputedStyle(el)
    return { left: style.paddingLeft, right: style.paddingRight }
  })
  expect(padding).toEqual({ left: '8px', right: '8px' })

  const short = await header.evaluate((el) => el.getBoundingClientRect().width)
  expect(short).toBeGreaterThan(64)
  expect(short).toBeLessThan(192)

  const long = await header.evaluate((el) => {
    const label = el.querySelector('span')
    if (!label) throw new Error('the row header has no label span')
    label.textContent = 'Downtown Santa Monica E Line Station (North)'
    const style = getComputedStyle(label)
    return {
      cellWidth: Math.round(el.getBoundingClientRect().width),
      labelHeight: Math.round(label.getBoundingClientRect().height),
      lineHeight: parseFloat(style.lineHeight),
      overflowsRight: el.scrollWidth > el.clientWidth + 1,
    }
  })

  expect(long.cellWidth).toBe(192)
  expect(long.labelHeight).toBe(long.lineHeight * 2)
  expect(long.overflowsRight).toBe(false)
})

test('the legend lines up with the grid and clears the last row', async ({ page }) => {
  await authorTallHeatmap(page)

  const grid = page.getByRole('grid')
  await expect(grid).toBeVisible()
  const gradient = page.getByTestId('heatmap-legend-gradient')
  const legendRow = page.locator('div:has(> [data-testid=heatmap-legend-gradient])').first()
  const valueLabel = legendRow.locator('span').first()

  const gridBox = await grid.boundingBox()
  const labelBox = await valueLabel.boundingBox()
  const rowBox = await legendRow.boundingBox()
  const gradientBox = await gradient.boundingBox()
  if (!gridBox || !labelBox || !rowBox || !gradientBox) throw new Error('the heatmap did not render')

  expect(labelBox.x).toBeGreaterThanOrEqual(gridBox.x)
  expect(labelBox.x).toBeLessThan(gridBox.x + 32)

  expect(gradientBox.y - rowBox.y).toBeGreaterThanOrEqual(8)
})
