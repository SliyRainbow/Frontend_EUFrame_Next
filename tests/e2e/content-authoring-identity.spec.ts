import { expect, test } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.skip(!process.env.EUFRAME_E2E_LIVE_BACKEND, 'Requires the disposable LiveBrowserSmokeIT backend fixture')

test('two consecutive editor saves preserve track and lyric identity', async ({ page }) => {
  await loginLiveFixture(page)

  const original = await page.request.get('/api/v1/content/articles/594/edit')
  expect(original.ok()).toBe(true)
  const before = (await original.json()).data.article
  const trackId = before.content.tracks[0].id
  const lyricsId = before.content.tracks[0].lyrics[0].id
  expect(lyricsId).toBe('975401')

  await page.goto('/creator/594')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByTestId('content-editor-shell')).toBeVisible()
  for (let attempt = 1; attempt <= 2; attempt++) {
    const title = 'Editor identity ' + test.info().project.name + ' ' + attempt
    await page.getByTestId('content-title-input').fill(title)
    const refreshed = page.waitForResponse(response =>
      response.request().method() === 'GET' && response.url().endsWith('/api/v1/content/articles/594/edit'))
    await page.getByTestId('editor-save').click()
    const response = await refreshed
    expect(response.ok()).toBe(true)
    const after = (await response.json()).data.article
    expect(after.content.tracks[0].id).toBe(trackId)
    expect(after.content.tracks[0].lyrics[0].id).toBe(lyricsId)
    expect(after.title).toBe(title)
    await expect(page.getByTestId('editor-save')).toBeEnabled()
    await expect(page.getByTestId('editor-dirty-state')).toHaveText(/All changes saved|所有更改已保存/)
  }
})
