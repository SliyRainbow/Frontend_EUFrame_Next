import { expect, test, type Page } from '@playwright/test'

/** Shared content fixtures use one owner. Respect its real login cooldown across desktop/mobile scenarios. */
export async function loginLiveFixture(page: Page, account = 'browser-fixture', password = 'FixturePassword1234'): Promise<void> {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(account)
  await page.getByTestId('auth-login-password').fill(password)
  let deadline = 0
  for (;;) {
    const pending = page.waitForResponse(response =>
      response.request().method() === 'POST' && response.url().endsWith('/api/v1/auth/login'))
    await page.getByTestId('auth-login-submit').click()
    const response = await pending
    if (response.status() !== 429) {
      expect(response.status(), await response.text()).toBe(200)
      break
    }
    if (!deadline) {
      deadline = Date.now() + 65_000
      test.info().setTimeout(test.info().timeout + 65_000)
    }
    if (Date.now() >= deadline) throw new Error('Fixture login remained rate limited after a complete cooldown window')
    // Only an actual 429 permits a retry; credential and infrastructure failures fail immediately.
    await new Promise(resolve => setTimeout(resolve, Math.min(10_000, deadline - Date.now())))
  }
  await expect(page).toHaveURL(/\/$/)
}
