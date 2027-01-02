import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.EUFRAME_E2E_PORT || 3100)
const baseURL = process.env.EUFRAME_E2E_BASE_URL || `http://127.0.0.1:${port}`
const skipBuild = process.env.EUFRAME_E2E_SKIP_BUILD === '1' || process.env.EUFRAME_E2E_SKIP_BUILD === 'true'
const browserChannel = process.env.EUFRAME_E2E_BROWSER_CHANNEL
const browserExecutablePath = process.env.EUFRAME_E2E_EXECUTABLE_PATH
const browserUse = browserChannel ? { channel: browserChannel } : {}
const browserLaunchOptions = browserExecutablePath ? { launchOptions: { executablePath: browserExecutablePath } } : {}
const parsedWorkers = Number(process.env.EUFRAME_E2E_WORKERS)
const ciWorkers = Number.isInteger(parsedWorkers) && parsedWorkers > 0 ? parsedWorkers : 3

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: true,
  timeout: process.env.CI ? 90_000 : 30_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? ciWorkers : undefined,
  reporter: process.env.CI
    ? [['line'], ['html', { open: 'never', outputFolder: 'playwright-report' }], ['json', { outputFile: 'test-results/results.json' }]]
    : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: process.env.CI ? 'on-first-retry' : 'off'
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...browserUse, ...browserLaunchOptions } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'], ...browserUse, ...browserLaunchOptions } }
  ],
  webServer: process.env.EUFRAME_E2E_BASE_URL
    ? undefined
    : {
        command: skipBuild
          ? `npm run preview -- --port ${port}`
          : `npm run build && npm run preview -- --port ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          NUXT_PUBLIC_SITE_URL: baseURL,
          NUXT_PUBLIC_API_BASE: '',
          NUXT_PUBLIC_WS_BASE: process.env.NUXT_PUBLIC_WS_BASE || 'http://127.0.0.1:8080',
          NUXT_API_PROXY_TARGET: process.env.NUXT_API_PROXY_TARGET || 'http://127.0.0.1:8080'
        }
      }
})
