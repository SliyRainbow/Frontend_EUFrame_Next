import { expect, test } from '@playwright/test'

/**
 * 全局音乐播放链路：详情页装载队列 → 跨路由迷你条常驻 → 沉浸层开合 → 停止。
 *
 * 详情数据由页面 SSR 直连真实后端（page.route 拦不到服务端 fetch），因此这里
 * 使用测试库里的真实文章（739，双音轨）；本用例只断言 UI 状态流转，
 * 不依赖音频能否真正出声。
 */
const ARTICLE_ID = '739'

test.describe('global music player', () => {
  test('mini bar persists across navigation and immersive overlay opens from it', async ({ page }) => {
    test.setTimeout(60_000)

    await page.goto(`/music/${ARTICLE_ID}`)
    await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' }).catch(() => {})
    await expect(page.getByTestId('music-player')).toBeVisible()

    // 迷你条在详情页装载全局队列后出现
    const bar = page.getByTestId('mini-player-bar')
    await expect(bar).toBeVisible({ timeout: 15_000 })
    await expect(bar).toContainText('Pop Song', { ignoreCase: true })

    // 跨路由（离开详情页）后迷你条仍在；选择器用 href 避免依赖 e2e 浏览器语言
    await page.locator('[data-testid="desktop-sidebar-region"] nav a[href="/"]').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('mini-player-bar')).toBeVisible()
    await expect(page.getByTestId('mini-player-bar')).toContainText('Pop Song', { ignoreCase: true })

    // 展开沉浸层 → Esc 关闭 → 停止并关闭迷你条
    await page.getByTestId('mini-player-expand').click()
    await expect(page.getByTestId('music-immersive-overlay')).toBeVisible()
    await expect(page.getByTestId('music-immersive-overlay')).toContainText('Pop Song', { ignoreCase: true })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('music-immersive-overlay')).toBeHidden()

    await page.getByTestId('mini-player-close').click()
    await expect(page.getByTestId('mini-player-bar')).toBeHidden()
  })
})
