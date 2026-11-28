import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the isolated content review fixture')

test('real members, deferred retries and comment unlock preserve the reading experience', async ({ page }, info) => {
  test.setTimeout(90_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const base = device === 'desktop' ? 986000 : 987000
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`/literature/${base + 2}`)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByTestId('content-member-login')).toBeVisible()
  await page.screenshot({ path: `target/review-member-gate-${device}.png`, fullPage: true })
  await page.getByTestId('content-member-login').click()
  await page.getByTestId('auth-login-account').fill(`review_reader_${device}`)
  await page.getByTestId('auth-login-password').fill('FixturePassword1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('content-member-login')).toHaveCount(0)
  await expect(page.getByText('Public introduction', { exact: true })).toBeVisible()
  await page.goto(`/literature/${base + 3}`)
  await expect(page.getByTestId('content-rating-gate')).toBeVisible()

  let failedOnce = false
  await page.route(`**/api/v1/interaction/articles/${base + 1}/comments?*`, async route => {
    if (!failedOnce) { failedOnce = true; await route.abort('failed') }
    else await route.continue()
  })
  await page.goto(`/literature/${base + 1}`)
  await expect(page.getByTestId('comments-retry')).toBeVisible()
  await page.getByTestId('comments-retry').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `target/review-comment-retry-${device}.png`, fullPage: true })
  await page.getByTestId('comments-retry').click()
  await expect(page.getByText('Existing root', { exact: true })).toBeVisible()
  await expect(page.getByText('Existing reply 25', { exact: true })).toHaveCount(0)
  await page.getByTestId('comment-expand-children').click()
  await page.getByTestId('comment-expand-children').click()
  await expect(page.getByText('Existing reply 25', { exact: true })).toBeVisible()
  const linkedReply = await page.getByText('Existing reply 25', { exact: true }).evaluate(element =>
    element.closest('[id^="comment-"]')?.id?.replace('comment-', ''))
  await expect(page.getByTestId('comment-expand-children')).toHaveCount(0)
  await expect(page.getByText('Unlocked regression passage', { exact: true })).toHaveCount(0)
  await page.getByTestId('comment-input').fill('Reader posted regression comment')
  await page.getByTestId('comment-submit').click()
  await expect(page.getByText('Unlocked regression passage', { exact: true })).toBeVisible()
  await expect(page.getByText('Reader posted regression comment', { exact: true })).toBeVisible()
  await expect(page.getByText('Existing root', { exact: true })).toBeVisible()
  await expect(page.getByText('Existing reply 25', { exact: true })).toBeVisible()
  expect(linkedReply).toBeTruthy()
  await page.goto(`/literature/${base + 1}?comment=${linkedReply}`)
  await expect(page.getByText('Existing reply 25', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
  await page.screenshot({ path: `target/review-reading-${device}.png`, fullPage: true })
  if (device === 'desktop') {
    await page.setViewportSize({ width: 900, height: 800 })
    await page.getByText('Existing reply 25', { exact: true }).scrollIntoViewIfNeeded()
    await expect(page.getByText('Existing reply 25', { exact: true })).toBeVisible()
    await page.screenshot({ path: 'target/review-reading-narrow.png', fullPage: true })
  }
})
