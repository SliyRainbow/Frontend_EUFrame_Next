import { expect, test, type Page } from '@playwright/test'

/**
 * 列表 ↔ 详情的滚动契约。
 *
 * 三条都曾经同时挂掉，根因是详情页模板是多根节点：<Transition> 拿不到可动画元素，
 * out-in 的 done() 永不调用，返回时旧页面卸载后新页面再也挂不上来（列表一片空白），
 * 且 onEnter 不触发，滚动位置既不归零也不还原。
 */

const SCROLL_CONTAINER = '[data-testid="app-content"]'

// 列表与详情都由 SSR 直连后端取数（page.route 拦不到服务端 fetch），没有真实数据时
// /video 里根本没有 a[href^="/video/"] 可点。CI 的 NUXT_API_PROXY_TARGET 是不可达的
// 占位地址（见 .github/workflows/quality.yml），因此默认跳过；
// 本地联调设 EUFRAME_E2E_LIVE_BACKEND=1 运行。
test.skip(
  !process.env.EUFRAME_E2E_LIVE_BACKEND,
  '需要可访问的后端与种子数据；设 EUFRAME_E2E_LIVE_BACKEND=1 后运行'
)

async function waitForAppHydration(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
}

function scrollTop(page: Page) {
  return page.evaluate(
    selector => document.querySelector<HTMLElement>(selector)!.scrollTop,
    SCROLL_CONTAINER
  )
}

test('list scroll position is reset on the detail page and restored on back', async ({ page }) => {
  await page.goto('/video')
  await waitForAppHydration(page)
  await page.waitForSelector('a[href^="/video/"]')

  const target = await page.evaluate((selector) => {
    const main = document.querySelector<HTMLElement>(selector)!
    // 需要一个真正能滚动的列表，否则这条用例什么也证明不了
    main.scrollTop = Math.min(600, main.scrollHeight - main.clientHeight)
    return main.scrollTop
  }, SCROLL_CONTAINER)
  expect(target).toBeGreaterThan(0)

  // 不能用 locator.click()：Playwright 会先把元素滚进视口，等于测试自己把容器滚回了 0。
  // 这里只点当前视口内已经可见的卡片，保持离开时的滚动位置。
  await page.evaluate((selector) => {
    const main = document.querySelector<HTMLElement>(selector)!
    const box = main.getBoundingClientRect()
    const link = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href^="/video/"]'))
      .find((anchor) => {
        const rect = anchor.getBoundingClientRect()
        return rect.top >= box.top && rect.bottom <= box.bottom
      })
    if (!link) throw new Error('no video link visible at the current scroll position')
    link.click()
  }, SCROLL_CONTAINER)

  await page.waitForURL(/\/video\/\d+/)
  await expect(page.getByTestId('video-detail-page')).toBeVisible()
  expect(await scrollTop(page)).toBe(0)

  await page.goBack()
  await page.waitForURL(/\/video$/)
  // 返回后列表必须真的渲染出来，而不是只剩一个空的滚动容器
  await expect(page.locator(`${SCROLL_CONTAINER} > *`).first()).toBeVisible()
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(target - 10)
})
