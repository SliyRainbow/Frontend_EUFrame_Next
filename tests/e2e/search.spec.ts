import { apiProblem } from '../fixtures/api-problem'
import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend search fixtures')

test('a long suggested game title finds its article and opens the correct detail', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = await page.getByTestId('topbar-search').isVisible()
  if (!desktop) await page.getByTestId('topbar-mobile-search').click()
  const input = page.getByTestId(desktop ? 'topbar-search' : 'topbar-search-mobile')
  await input.fill('冬日归途')
  const suggestions = page.getByTestId(desktop ? 'topbar-search-suggestions' : 'topbar-search-mobile-suggestions')
  const suggested = suggestions.getByText(/Open Pony/)
  const title = (await suggested.innerText()).trim()
  expect(title.length).toBeGreaterThan(100)
  await suggested.click()
  await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('q') === title)
  const result = page.getByTestId('search-content-feed').getByTestId('game-card')
  await expect(result).toContainText('冬日归途')
  const workLink = result.getByTestId('game-card-link')
  await expect(workLink).toHaveAttribute('href', '/games/977001')
  await workLink.click()
  await expect(page).toHaveURL(/\/games\/977001$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('冬日归途')
})

test('search shares category cards and metadata, and uses neutral user avatar icons', async ({ page }, info) => {
  await page.goto('/search?q=' + encodeURIComponent('搜索回归'))
  const result = page.getByTestId('search-page')
  await expect(result.getByTestId('search-content-feed')).toHaveAttribute('data-layout-ready', 'true')
  await expect(result.getByTestId('gallery-card')).toBeVisible()
  await expect(result.getByTestId('literature-book-card')).toContainText('4200字')
  await expect(result.getByTestId('literature-book-card')).toContainText('21 分钟')
  await expect(result.getByTestId('music-mini-card-author')).toHaveText('Browser fixture')
  await expect(result.getByTestId('music-mini-card-duration')).toHaveText('03:05')
  expect(await result.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('search-cards.png'), fullPage: true })

  await page.goto('/search?q=Browser%20fixture&tab=user')
  const avatar = page.getByTestId('user-card-avatar').first()
  await expect(avatar.getByTestId('user-card-avatar-fallback')).toBeVisible()
  expect(await avatar.evaluate(node => getComputedStyle(node).backgroundImage)).toBe('none')
  await page.getByTestId('search-page').screenshot({ path: info.outputPath('search-user-icons.png') })
})

test('an empty music search has no stale cards or empty frame while loading and failures are retryable', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('冬日归途'))
  const result = page.getByTestId('search-page')
  await expect(result.getByTestId('game-card')).toBeVisible()
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  let fail = true
  await page.route('**/api/v1/search/result?**', async (route) => {
    await gate
    if (fail) await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify(apiProblem(503, 'api.unavailable')) })
    else await route.continue()
  })
  await result.getByTestId('search-tab-music').click()
  await expect(result.getByTestId('search-loading')).toBeVisible()
  await expect(result.getByTestId('search-music-list')).toHaveCount(0)
  await expect(result.getByTestId('empty-state')).toHaveCount(0)
  release()
  await expect(result.getByTestId('search-error')).toBeVisible()
  await expect(result.getByTestId('empty-state')).toHaveCount(0)
  fail = false
  await result.getByTestId('search-retry').click()
  await expect(result.getByTestId('empty-state')).toHaveText('没有找到相关结果')
  await expect(result.getByTestId('search-music-list')).toHaveCount(0)
})
