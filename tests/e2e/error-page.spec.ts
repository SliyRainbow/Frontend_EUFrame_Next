import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN' })

test('nonexistent route renders the branded 404 page with Home, Search, and Help Center recovery links', async ({ page }) => {
  const externalIcons: string[] = []
  const pageErrors: string[] = []

  page.on('request', (request) => {
    if (/iconify\.(design|net)/.test(request.url())) externalIcons.push(request.url())
  })
  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })

  // Simulate an unreachable backend while loading the error route to ensure no secondary failure occurs.
  await page.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }))

  const response = await page.goto('/nonexistent-route-check')
  expect(response?.status()).toBe(404)

  const errorPage = page.getByTestId('branded-error-page')
  await expect(errorPage).toBeVisible()
  await expect(errorPage).toHaveAttribute('data-error-status', '404')
  await expect(errorPage).toHaveAttribute('data-error-category', 'notFound')
  await expect(page.getByTestId('error-status-code')).toHaveText('404')
  await expect(page.getByTestId('error-title')).toHaveText('这里似乎走偏了方向')

  const homeButton = page.getByTestId('error-action-home')
  const retryButton = page.getByTestId('error-action-retry')
  const searchLink = page.getByTestId('error-link-search')
  const docsLink = page.getByTestId('error-link-docs')

  await expect(homeButton).toBeVisible()
  await expect(retryButton).toBeVisible()
  await expect(searchLink).toHaveAttribute('href', '/search')
  await expect(docsLink).toHaveAttribute('href', '/docs')

  expect(externalIcons).toEqual([])
  expect(pageErrors).toEqual([])

  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate((mode) => {
      document.documentElement.classList.toggle('dark', mode === 'dark')
    }, theme)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }

  // Verify clicking the Help Center link recovers out of the error state into /docs.
  await page.unroute('**/api/**')
  await page.route('**/api/v1/system/settings', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: {} }) }))
  await page.route('**/api/v1/content/documents/categories', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: [] }) }))
  await page.route(/\/api\/v1\/content\/documents(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ data: { content: [], number: 0, totalPages: 0, totalElements: 0, size: 30, first: true, last: true } })
  }))

  await docsLink.click()
  await expect(page).toHaveURL(/\/docs$/)
})
