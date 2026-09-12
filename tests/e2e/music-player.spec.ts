import { expect, test, type Page } from '@playwright/test'

/**
 * 全局音乐播放链路：详情页装载队列 → 跨路由迷你条常驻 → 沉浸层开合 → 停止。
 *
 * 详情数据由页面 SSR 直连真实后端（page.route 拦不到服务端 fetch），因此本用例
 * 必须对着一个有种子数据的后端跑；只断言 UI 状态流转，不依赖音频能否真正出声。
 *
 * **选文章的硬性条件**：必须是 content_rating = GENERAL 的已发布公开文章。
 * 本用例以匿名身份访问，而游客的可见分级上限缺省就是 GENERAL —— 早先这里用的是
 * 739（TEEN 分级），SSR 取详情时被分级门禁挡回 403/40331，页面渲染的是"分级受限"
 * 引导页，music-player 根本不存在，用例必然失败。现改用 593（GENERAL、双音轨）。
 */
const ARTICLE_ID = '593'
/** 593 两首曲目的公共子串，用来断言迷你条/沉浸层显示的是当前曲目。 */
const TRACK_TITLE = 'Poniryoshka'

/**
 * 经侧栏回首页。
 *
 * 两个视口要走不同入口：桌面侧栏在 Pixel 7 视口下虽然仍在 DOM 里，但不可见，
 * 直接点会一直等到超时。这里沿用 public-shell / critical-flows 的判定方式。
 * 选择器用 href 而非文案，避免依赖 e2e 浏览器语言。
 */
async function goHomeViaSidebar(page: Page) {
  const desktopSidebar = page.getByTestId('desktop-sidebar-region')
  if (await desktopSidebar.isVisible()) {
    await desktopSidebar.locator('nav a[href="/"]').click()
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/"]').click()
  }
  await expect(page).toHaveURL(/\/$/)
}

test.describe('global music player', () => {
  // CI 里 NUXT_API_PROXY_TARGET 指向不可达的占位地址（见 .github/workflows/quality.yml），
  // 拿不到 SSR 详情数据，这条链路无法验证。本地联调时设 EUFRAME_E2E_LIVE_BACKEND=1 运行。
  test.skip(
    !process.env.EUFRAME_E2E_LIVE_BACKEND,
    '需要可访问的后端与种子数据；设 EUFRAME_E2E_LIVE_BACKEND=1 后运行'
  )

  test('mini bar persists across navigation and immersive overlay opens from it', async ({ page }) => {
    // 这条链路要走完 装载队列 → 跨路由 → 沉浸层开合 → 停止 四段，
    // 且首播要等音频元数据，60s 在移动视口下偏紧。
    test.setTimeout(90_000)

    await page.goto(`/music/${ARTICLE_ID}`)
    // 严格等待而非 catch 吞掉：hydration 没完成时后续交互全部不可靠，
    // 静默继续只会把失败伪装成"元素找不到"。
    await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
    await expect(page.getByTestId('music-player')).toBeVisible()

    // 全局队列由播放器交互装载：pages/music/[id].vue 的 ensurePageQueue 只在
    // toggle / playIndex / selectTrack 里调用，进入详情页本身不会预装载。
    // 因此先按下播放再断言迷你条。ensurePageQueue 在 player.toggle() 之前同步执行，
    // 所以即便音频因 CDN 或自动播放策略没真正出声，队列与 meta 也已就绪。
    await page.getByTestId('music-play-toggle').click()

    // 迷你条在全局队列装载后出现
    const bar = page.getByTestId('mini-player-bar')
    await expect(bar).toBeVisible({ timeout: 15_000 })
    await expect(bar).toContainText(TRACK_TITLE, { ignoreCase: true })

    // 跨路由（离开详情页）后迷你条仍在
    await goHomeViaSidebar(page)
    await expect(page.getByTestId('mini-player-bar')).toBeVisible()
    await expect(page.getByTestId('mini-player-bar')).toContainText(TRACK_TITLE, { ignoreCase: true })

    // 展开沉浸层 → Esc 关闭 → 停止并关闭迷你条
    await page.getByTestId('mini-player-expand').click()
    await expect(page.getByTestId('music-immersive-overlay')).toBeVisible()
    await expect(page.getByTestId('music-immersive-overlay')).toContainText(TRACK_TITLE, { ignoreCase: true })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('music-immersive-overlay')).toBeHidden()

    // 迷你条初始是吸附折叠态（is-docked），此时传输/操作键组带 pointer-events-none，
    // 关闭键点不到。解除吸附靠点击胶囊本身（MiniPlayerBar 容器上的 @click），
    // 而 mini-player-expand 带 @click.stop 不会冒泡，点它只开沉浸层。
    // 因此这里点胶囊左侧的提示区（展开按钮之外）来展开控制键组。
    await page.getByTestId('mini-player-bar').click({ position: { x: 6, y: 22 } })

    const close = page.getByTestId('mini-player-close')
    await expect(close).toBeVisible()
    await close.click()
    await expect(page.getByTestId('mini-player-bar')).toBeHidden()
  })
})
