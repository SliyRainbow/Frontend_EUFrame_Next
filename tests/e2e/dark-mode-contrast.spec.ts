import { expect, test } from '@playwright/test'
import { themeColors } from '../../app/features/theme/model/palette'

test.use({ locale: 'zh-CN' })

const customColors = themeColors({ primary: '#008577', secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD' })!
const customThemeCss = Object.entries(customColors).map(([mode, colors]) =>
  `:root${mode === 'dark' ? '.dark' : ':not(.dark)'}{${Object.entries(colors).map(([key, value]) => `--md-sys-color-${key}:${value}`).join(';')}}`
).join('')

async function measureContrast(locator: ReturnType<import('@playwright/test').Page['locator']>) {
  return locator.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => {})))
    const style = getComputedStyle(element)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')!
    function color(value: string) {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = value
      context.fillRect(0, 0, 1, 1)
      return Array.from(context.getImageData(0, 0, 1, 1).data)
    }
    function luminance(channels: number[]) {
      const [r, g, b] = channels.slice(0, 3).map((channel) => {
        const value = channel / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return r! * 0.2126 + g! * 0.7152 + b! * 0.0722
    }
    const foreground = color(style.color)
    const background = color(style.backgroundColor)
    const a = luminance(foreground)
    const b = luminance(background)
    return {
      foreground,
      background,
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    }
  })
}

test('MD3 primary, success, and error surface primitives preserve >= 4.5:1 contrast across light, dark, and custom themes', async ({ page }, info) => {
  await page.route('**/api/v1/system/settings', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ data: {} })
  }))
  await page.route('**/api/v1/me/profile', route => route.fulfill({
    status: 401,
    contentType: 'application/problem+json',
    body: JSON.stringify({ title: 'Unauthorized', status: 401, detail: 'api.authentication_required' })
  }))

  await page.goto('/messages')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const guestLogin = page.getByTestId('messages-guest-login')
  await expect(guestLogin).toBeVisible()

  await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.id = 'md3-contrast-probe'
    probe.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999;display:flex;gap:8px;padding:12px;border-radius:16px;background:var(--md-sys-color-surface-container);'
    probe.innerHTML = [
      '<button type="button" data-testid="probe-primary" class="ui-surface--primary h-9 rounded-xl px-4 text-sm font-semibold">Primary</button>',
      '<button type="button" data-testid="probe-success" class="ui-surface--success h-7 rounded-full px-3 text-xs font-medium">Approve</button>',
      '<span data-testid="probe-error" class="ui-surface--error grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold">9</span>'
    ].join('')
    document.body.appendChild(probe)
  })

  const targets = [
    { name: 'messages-guest-login', locator: guestLogin },
    { name: 'ui-surface--primary', locator: page.getByTestId('probe-primary') },
    { name: 'ui-surface--success', locator: page.getByTestId('probe-success') },
    { name: 'ui-surface--error', locator: page.getByTestId('probe-error') }
  ]

  for (const palette of ['default', 'custom'] as const) {
    if (palette === 'custom') await page.addStyleTag({ content: customThemeCss })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /dark/ : /light/)
      for (const target of targets) {
        const actual = await measureContrast(target.locator)
        await info.attach(`${target.name}-${palette}-${colorScheme}`, {
          body: JSON.stringify(actual),
          contentType: 'application/json'
        })
        const minExpected = palette === 'default'
          ? (colorScheme === 'dark' ? 7.7 : 6.3)
          : 4.5
        expect(actual.contrast, `${target.name} / ${palette} / ${colorScheme}: ${JSON.stringify(actual)}`).toBeGreaterThanOrEqual(minExpected)
        expect(actual.background[3]).toBe(255)
      }
      if (palette === 'default') {
        await page.screenshot({ path: info.outputPath(`md3-contrast-${colorScheme}.png`) })
      }
    }
  }
})
