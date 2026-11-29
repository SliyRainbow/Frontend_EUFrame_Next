import { expect, test } from '@playwright/test'
import { useSockJsFallback } from '../fixtures/sockjs-fallback'

test('real video watching counts distinct browsers and survives closing one of two tabs', async ({ page, context, browser, baseURL }) => {
  test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend video fixture')
  test.setTimeout(90_000)
  await page.goto('/video/976001')
  await expect(page.getByTestId('watching-count')).toHaveText(/^\s*1\s/, { timeout: 25_000 })
  const second = await context.newPage()
  await second.goto('/video/976001')
  await expect(second.getByTestId('watching-count')).toHaveText(/^\s*1\s/, { timeout: 25_000 })
  const independent = await browser.newContext({ baseURL })
  try {
    await useSockJsFallback(independent)
    const third = await independent.newPage()
    await third.goto('/video/976001')
    await expect(third.getByTestId('watching-count')).toHaveText(/^\s*2\s/, { timeout: 25_000 })
    await page.close()
    await expect(second.getByTestId('watching-count')).toHaveText(/^\s*2\s/, { timeout: 15_000 })
    await second.close()
    await expect(third.getByTestId('watching-count')).toHaveText(/^\s*1\s/, { timeout: 15_000 })
  } finally {
    await independent.close()
  }
})
