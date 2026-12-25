import { expect, type Page, type Response } from '@playwright/test'

/**
 * Navigates to a route via SSR and awaits client hydration so Vue event listeners and custom
 * elements are active before subsequent pointer/keyboard interactions.
 */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
}

/**
 * Reloads the current route and awaits client hydration before subsequent interactions.
 */
export async function reloadHydrated(page: Page): Promise<void> {
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
}

/**
 * Safely reads text from a Playwright response; HTTP 204/304 carry no body frame in Chromium CDP.
 */
export async function readResponseText(response: Response): Promise<string> {
  if (response.status() === 204 || response.status() === 304) return ''
  return await response.text()
}

/** Reads the application payload after a browser action and verifies the empty-response contract. */
export async function readActionData(response: Response) {
  if (response.status() === 204) {
    const contentLength = response.headers()['content-length']
    expect(contentLength === undefined || contentLength === '0').toBe(true)
    return undefined
  }
  return (await response.json()).data
}
