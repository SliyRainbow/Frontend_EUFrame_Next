import type { BrowserContext, Page } from '@playwright/test'

/** Exercise the browser's HTTP SockJS transport against the real broker. */
export async function useSockJsFallback(browser: BrowserContext | Page) {
  await browser.addInitScript(() => {
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: undefined })
  })
}
