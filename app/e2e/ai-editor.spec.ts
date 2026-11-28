import { expect, test, type Page } from '@playwright/test'
import { SKIP_UNLESS_AI, aiEnabledOnServer } from './ai-posture'


async function ensureAuthed(page: Page) {
  await page.goto('/')
  const email = page.getByRole('textbox', { name: /email/i })

  if (await email.isVisible().catch(() => false)) {
    await email.fill('admin@example.com')
    await page.getByLabel(/password/i).fill('mock')
    await page.getByRole('button', { name: /sign in/i }).click()
  }

  await page.waitForLoadState('networkidle')
}

const SURFACE_TIMEOUT = 60_000


const MANUAL_SQL = '-- manual smoke, no AI in the loop'

test.describe.configure({ timeout: 120_000 })

test('AI disabled: no AI affordance anywhere and the manual SQL path is whole', async ({
  page,
  request,
}) => {
  test.skip(
    await aiEnabledOnServer(request),
    'this server has ai.enabled true, so the disabled posture is covered by the plain pnpm test:e2e run'
  )

  const pageErrors: Error[] = []
  const aiRequests: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error))
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/ai/')) aiRequests.push(req.url())
  })

  await ensureAuthed(page)
  await page.goto('/queries/new')

  const editor = page.locator('.monaco-editor').first()
  await expect(editor).toBeVisible({ timeout: SURFACE_TIMEOUT })

  await expect(page.getByRole('tablist', { name: 'Authoring mode' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Visual' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'SQL Editor' })).toHaveCount(0)
  await expect(page.getByLabel('Generate SQL with AI')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /generate draft/i })).toHaveCount(0)
  await expect(page.getByText('Visual builder', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Visualization' })).toHaveCount(0)

  await editor.click()
  await page.keyboard.insertText(MANUAL_SQL)
  await expect(editor).toContainText(MANUAL_SQL)

  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('Query executed successfully (mock)')).toBeVisible({
    timeout: SURFACE_TIMEOUT,
  })

  expect(aiRequests).toEqual([])
  expect(pageErrors.map((error) => error.message)).toEqual([])
})

test('AI enabled: the prompt bar drafts SQL and the Visual builder compiles then locks to PRO', async ({
  page,
  request,
}) => {
  test.skip(
    !(await aiEnabledOnServer(request)),
    SKIP_UNLESS_AI
  )

  const pageErrors: Error[] = []
  page.on('pageerror', (error) => pageErrors.push(error))

  await ensureAuthed(page)
  await page.goto('/queries/new')

  const editor = page.locator('.monaco-editor').first()
  await expect(editor).toBeVisible({ timeout: SURFACE_TIMEOUT })

  await page.getByLabel('Generate SQL with AI').fill('busiest vehicles by day');
  await page.getByRole('button', { name: 'Generate draft' }).click()

  await expect(page.getByText(/grounded in vehicle_locations/)).toBeVisible({
    timeout: SURFACE_TIMEOUT,
  })
  await expect(editor).toContainText('vehicle_locations')

  await expect(page.getByText('Query executed successfully (mock)')).toHaveCount(0)

  const iterate = page.getByLabel('Edit with prompt')
  await expect(iterate).toBeVisible()
  await iterate.fill('only the last seven days')
  await page.getByRole('button', { name: 'Update draft' }).click()
  await expect(page.getByText(/grounded in vehicle_locations/)).toBeVisible()

  const authoring = page.getByRole('tablist', { name: 'Authoring mode' })
  await authoring.getByRole('tab', { name: 'Visual' }).click()

  await expect(page.getByText('Visual builder', { exact: true })).toBeVisible({
    timeout: SURFACE_TIMEOUT,
  })
  await expect(page.getByRole('heading', { name: 'Dimensions' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Dataset' })).toBeVisible()

  await expect(page.getByRole('region', { name: 'Data' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Visualization' })).toBeVisible()

  await page.getByRole('button', { name: 'line', exact: true }).click()
  await page.getByRole('button', { name: 'Add measure' }).click()

  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('Query executed successfully (mock)')).toBeVisible({
    timeout: SURFACE_TIMEOUT,
  })

  await page.getByRole('radio', { name: 'Bar', exact: true }).click()
  await page.getByRole('button', { name: 'Run', exact: true }).click()

  const chartTab = page.getByRole('tab', { name: 'Bar', exact: true })
  await expect(chartTab).toBeVisible({ timeout: SURFACE_TIMEOUT })
  await expect(chartTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText(/Failed to render visualization/i)).toHaveCount(0)

  await page.getByRole('button', { name: 'Open in SQL Editor', exact: true }).click()

  await expect(editor).toBeVisible({ timeout: SURFACE_TIMEOUT })
  await expect(editor).toContainText('rail_network_daily_ridership')
  await expect(editor).toContainText('sum(vehicle_count)')
  await expect(editor).toContainText('GROUP BY line')
  await expect(page.getByText(/Locked to PRO/)).toHaveCount(0)

  const visualTab = authoring.getByRole('tab', { name: 'Visual' })
  await expect(visualTab).toBeEnabled()
  await visualTab.click()

  await expect(page.getByText('Visual builder', { exact: true })).toBeVisible({
    timeout: SURFACE_TIMEOUT,
  })
  await expect(page.getByRole('button', { name: 'line', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(page.getByRole('radio', { name: 'Bar', exact: true })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  await expect(editor).toHaveCount(0)

  expect(pageErrors.map((error) => error.message)).toEqual([])
})
