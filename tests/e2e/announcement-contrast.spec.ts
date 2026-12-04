import { expect, test } from '@playwright/test'
import { themeColors } from '../../app/features/theme/model/theme-palette'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const customColors = themeColors({ primary: '#008577', secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD' })!
const customThemeCss = Object.entries(customColors).map(([mode, colors]) =>
  `:root${mode === 'dark' ? '.dark' : ':not(.dark)'}{${Object.entries(colors).map(([key, value]) => `--md-sys-color-${key}:${value}`).join(';')}}`
).join('')

for (const level of ['info', 'warning', 'critical']) {
  test(`${level} announcement keeps readable colors in light, dark and custom themes`, async ({ page }, info) => {
    const text = `系统通知 · ${level}：公告内容应清晰可读。`
    await page.route('**/api/system/settings', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
      announcement: { announcementEnabled: true, announcementText: text, announcementLevel: level }
    } }) }))
    await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
    await gotoWithLoginDialog(page)
    await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    const announcement = page.getByTestId('global-announcement')
    await expect(announcement).toHaveText(text)
    await expect(announcement).toHaveAttribute('data-level', level)
    await expect(announcement).toHaveCSS('border-bottom-width', '0px')
    for (const palette of ['default', 'custom']) {
      if (palette === 'custom') await page.addStyleTag({ content: customThemeCss })
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /dark/ : /light/)
        const actual = await announcement.evaluate(element => {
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
            const [r, g, b] = channels.slice(0, 3).map(channel => {
              const value = channel / 255
              return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
            })
            return r! * 0.2126 + g! * 0.7152 + b! * 0.0722
          }
          const foreground = color(style.color)
          const background = color(style.backgroundColor)
          const a = luminance(foreground)
          const b = luminance(background)
          return { foreground, background, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
            overflow: element.scrollWidth > element.clientWidth }
        })
        await info.attach(`${palette}-${colorScheme}-colors`, { body: JSON.stringify(actual), contentType: 'application/json' })
        await announcement.screenshot({ path: info.outputPath(`${level}-${palette}-${colorScheme}.png`), scale: 'css' })
        expect.soft(actual.contrast, `${level} / ${palette} / ${colorScheme}: ${JSON.stringify(actual)}`).toBeGreaterThanOrEqual(4.5)
        expect(actual.background[3]).toBe(255)
        expect(actual.overflow).toBe(false)
      }
    }
  })
}
