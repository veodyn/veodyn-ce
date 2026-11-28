import { expect, test } from '@playwright/test'

test('every column header label is the size its header cell declares', async ({ page }) => {
  await page.goto('/captures')
  await page.waitForLoadState('networkidle')

  const headers = page.locator('thead th')
  await expect(headers.first()).toBeVisible()

  const sizes = await headers.evaluateAll((cells) =>
    cells
      .map((th) => {
        const label = th.querySelector('button, span')
        return label
          ? {
              text: (th.textContent ?? '').trim(),
              tag: label.tagName,
              cell: getComputedStyle(th).fontSize,
              label: getComputedStyle(label).fontSize,
            }
          : null
      })
      .filter((entry) => entry !== null)
  )

  expect(sizes.some((s) => s.tag === 'BUTTON')).toBe(true)
  expect(sizes.some((s) => s.tag === 'SPAN')).toBe(true)

  for (const size of sizes) {
    expect(size.label, `header "${size.text}" (${size.tag})`).toBe(size.cell)
  }
  expect(new Set(sizes.map((s) => s.label)).size).toBe(1)
})
