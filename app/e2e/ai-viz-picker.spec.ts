import { expect, test, type Page } from '@playwright/test'
import { SKIP_UNLESS_AI, aiEnabledOnServer } from './ai-posture'

async function openPicker(page: Page) {
  await page.goto('/queries/new')
  await page.waitForLoadState('networkidle')
  await page.getByRole('tab', { name: 'Visual' }).click()
  await page.getByRole('region', { name: 'Visualization' }).waitFor()
}

function boxOf(page: Page, label: string) {
  return page.getByRole('radio', { name: label }).evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      borderColor: style.borderTopColor,
      hasRing: style.boxShadow !== 'none' && style.boxShadow !== '',
      checked: el.getAttribute('aria-checked'),
    }
  })
}

test('the picked visualization reads as picked, and hover does not fake it', async ({
  page,
  request,
}) => {
  test.skip(!(await aiEnabledOnServer(request)), SKIP_UNLESS_AI)
  await openPicker(page)

  await page.getByRole('radio', { name: 'Bar' }).click()
  await page.mouse.move(5, 500)

  const unpicked = await boxOf(page, 'Pie')
  expect(unpicked.checked).toBe('false')
  expect(unpicked.hasRing).toBe(false)

  await expect
    .poll(async () => (await boxOf(page, 'Bar')).borderColor)
    .not.toBe(unpicked.borderColor)

  const picked = await boxOf(page, 'Bar')
  expect(picked.checked).toBe('true')
  expect(picked.hasRing).toBe(true)

  await page.getByRole('radio', { name: 'Pie' }).hover()
  const hovered = await boxOf(page, 'Pie')
  expect(hovered.checked).toBe('false')
  expect(hovered.borderColor).not.toBe(picked.borderColor)
  expect(hovered.hasRing).toBe(false)
})

test('the picker keeps one choice checked and moves it with the keyboard', async ({
  page,
  request,
}) => {
  test.skip(!(await aiEnabledOnServer(request)), SKIP_UNLESS_AI)
  await openPicker(page)

  await expect(page.getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true')

  await page.getByRole('radio', { name: 'Table' }).press('ArrowRight')

  await expect(page.getByRole('radio', { name: 'Line' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'false')
})
