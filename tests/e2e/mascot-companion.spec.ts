import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN' })

test('mascot companion defaults to left-sidebar peeking cat pose, tracks sidebar collapse, expands without speech-bubble shift, and answers archive queries', async ({ page }, info) => {
  const isMobile = info.project.name.includes('mobile')

  await page.route('**/api/content/feed**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, data: { items: [], nextCursor: null, hasMore: false, size: 20 } })
  }))
  await page.route('**/api/recommendations**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, data: { items: [], nextCursor: null, hasMore: false, size: 20 } })
  }))
  await page.route('**/api/search/result**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      code: 200,
      data: {
        content: [
          {
            id: '424',
            type: 'MUSIC',
            title: 'CODE PHANTOM (feat. Blackened Blue)',
            summary: 'MLP 金属核同人单曲',
            coverUrl: null,
            authorId: '397',
            authorNickname: '叨叨jess',
            authorAvatar: null,
            views: 148,
            likes: 3,
            comments: 2,
            favorites: 1,
            publishedAt: '2024-02-03T00:00:00Z',
            tags: ['金属核']
          }
        ],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 4,
        first: true,
        last: true
      }
    })
  }))

  if (!isMobile) {
    await page.setViewportSize({ width: 1440, height: 960 })
  }
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')

  const dock = page.getByTestId('mascot-companion')
  await expect(dock).toBeVisible()
  await expect(dock).toHaveClass(/is-peeking/)
  await expect(page.getByTestId('mascot-canvas')).toBeVisible({ timeout: 15_000 })

  if (!isMobile) {
    // Verify peeking anchor sits right at the desktop sidebar's right border and stays 0ms locked mid-transition
    const sidebarRegion = page.getByTestId('desktop-sidebar-region')
    const sidebarBox = await sidebarRegion.boundingBox()
    const dockLeft = await dock.evaluate(el => Number.parseFloat(getComputedStyle(el).left))
    expect(sidebarBox).not.toBeNull()
    expect(Math.abs(dockLeft - sidebarBox!.width)).toBeLessThan(2)

    await sidebarRegion.getByTestId('sidebar-toggle').click()
    await page.waitForTimeout(120)
    const midDelta = await page.evaluate(() => {
      const sb = document.querySelector('[data-testid="desktop-sidebar-region"]')!
      const mc = document.querySelector('[data-testid="mascot-companion"]')!
      return Math.abs(Number.parseFloat(getComputedStyle(mc).left) - sb.getBoundingClientRect().width)
    })
    expect(midDelta).toBeLessThan(2)
    await page.waitForTimeout(260)
    await sidebarRegion.getByTestId('sidebar-toggle').click()
    await page.waitForTimeout(340)
  }

  // Click peeking mascot to hop out into full stage
  const recall = page.getByTestId('mascot-recall-button')
  await expect(recall).toBeVisible()
  await recall.click()
  await expect(dock).toHaveClass(/is-expanded/)
  await expect(page.getByTestId('mascot-ask-toggle')).toBeVisible()

  // Wait for expand transition to settle, then verify speech bubble causes 0px horizontal shift
  await page.waitForTimeout(420)
  const beforeBubbleBox = await page.getByTestId('mascot-stage').boundingBox()
  expect(beforeBubbleBox).not.toBeNull()

  await page.getByTestId('mascot-character-hit').click()
  await expect(page.getByTestId('mascot-speech-bubble')).toBeVisible()
  const duringBubbleBox = await page.getByTestId('mascot-stage').boundingBox()
  expect(duringBubbleBox).not.toBeNull()
  expect(Math.abs(duringBubbleBox!.x - beforeBubbleBox!.x)).toBeLessThan(1)

  // Open lightweight assistant popover to the right of the mascot and query archive
  await page.getByTestId('mascot-ask-toggle').click()
  const popover = page.getByTestId('mascot-assistant-popover')
  await expect(popover).toBeVisible()

  if (!isMobile) {
    const stageBox = await page.getByTestId('mascot-stage').boundingBox()
    const popoverBox = await popover.boundingBox()
    expect(stageBox).not.toBeNull()
    expect(popoverBox).not.toBeNull()
    expect(popoverBox!.x).toBeGreaterThanOrEqual(stageBox!.x + stageBox!.width)
  }

  await popover.getByTestId('mascot-assistant-input').fill('找一下《CODE PHANTOM》音乐')
  await popover.getByTestId('mascot-assistant-send').click()
  await expect(popover.getByTestId('mascot-assistant-resource')).toContainText('CODE PHANTOM')

  // Collapse back behind the left sidebar into peeking cat pose
  await page.getByTestId('mascot-collapse-button').click()
  await expect(dock).toHaveClass(/is-peeking/)
  await expect(recall).toBeVisible()
})
