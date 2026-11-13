import { expect, test, type Page, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })
const items = Array.from({ length: 12 }, (_, index) => ({
  id: String(985000 + index), authorId: '42', type: 'MUSIC',
  title: index === 1 ? 'MusicTitleWithoutSpacesThatShouldStayInsideTheCarouselOnNarrowScreens' : `【专辑推荐】友谊的声音与远方的故事 ${index + 1}`,
  summary: '', cover: index === 2 ? null : { id: String(index + 1), url: `/music-carousel-${index % 6}.svg`, width: 400, height: 400 },
  author: { id: '42', displayName: '作品发布者', avatarUrl: null },
  stats: { views: 113, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z',
  tags: ['音乐', '同人'], preview: { kind: 'MUSIC', artist: '音乐人', album: '专辑', durationMs: null }
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

async function mocks(page: Page, gate = Promise.resolve(), requests: URLSearchParams[] = []) {
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    if (url.pathname === '/api/recommendations') query.set('sort', 'recommended')
    requests.push(query)
    await gate
    await fulfill(route, { items, nextCursor: null, hasMore: false, size: 12 })
  })
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/music-carousel-*.svg', route => {
    const index = Number(route.request().url().match(/music-carousel-(\d)/)![1])
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${['#486c81', '#81648c', '#42675f', '#a55c6b', '#87722f', '#6f6f88'][index]}"/><circle cx="200" cy="180" r="100" fill="#ecdcf1"/><text x="200" y="215" text-anchor="middle" font-size="100" fill="#403245">${index + 1}</text></svg>` })
  })
}

async function openMusic(page: Page) {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="music"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="music"]').click()
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`music carousel preserves centered previews and keyboard controls (${theme})`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const requests: URLSearchParams[] = []
    await mocks(page, gate, requests)
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]
    const loadingWidths = new Map<number, number>()
    try {
      await openMusic(page)
      await expect(page.getByTestId('music-feature-carousel-skeleton')).toBeVisible()
      const skeletons = page.getByTestId('content-discovery-skeleton')
      await expect(skeletons).toHaveCount(1)
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        const layout = await skeletons.first().evaluate(element => ({
          columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
          cardWidth: element.firstElementChild!.getBoundingClientRect().width
        }))
        expect(layout.columns).toBe(width >= 1280 ? 6 : width >= 768 ? 4 : width >= 640 ? 3 : 2)
        loadingWidths.set(width, layout.cardWidth)
      }
    } finally { release() }
    const carousel = page.getByTestId('music-feature-carousel')
    await expect(carousel).toBeVisible()
    await expect(carousel.getByTestId('music-carousel-slide')).toHaveCount(5)
    await expect(carousel.getByTestId('music-carousel-pause')).toHaveCount(0)
    await expect(page.getByTestId('shelf-scroller')).toHaveCount(0)
    await expect(page.getByTestId('music-random-section')).toHaveCount(0)
    await expect(page.getByTestId('music-popular-section')).toHaveCount(0)
    expect(requests.map(query => ({ sort: query.get('sort'), size: query.get('size'), seed: query.get('seed') }))
      .sort((a, b) => a.sort!.localeCompare(b.sort!))).toEqual([
      { sort: 'recommended', size: '12', seed: null },
      { sort: 'trending', size: '5', seed: null }
    ])
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      {
        const section = page.getByTestId('content-discovery-feed')
        await expect(section.getByTestId('music-mini-card')).toHaveCount(12)
        const grid = section.getByTestId('content-discovery-grid')
        const layout = await grid.evaluate(element => {
          const cards = [...element.children].map(child => child.getBoundingClientRect())
          const bounds = element.getBoundingClientRect()
          return {
            columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
            firstRow: cards.filter(card => Math.abs(card.top - cards[0]!.top) < 1).length,
            cardWidth: cards[0]!.width,
            rowFits: cards.every(card => card.left >= bounds.left - 1 && card.right <= bounds.right + 1),
            overflow: element.scrollWidth > element.clientWidth + 1,
            cardOverflow: [...element.children].some(child => child.scrollWidth > child.clientWidth + 1)
          }
        })
        expect(layout.columns).toBe(width >= 1280 ? 6 : width >= 768 ? 4 : width >= 640 ? 3 : 2)
        expect(layout.firstRow).toBe(layout.columns)
        expect(layout.cardWidth).toBeCloseTo(loadingWidths.get(width)!, 0)
        expect(layout.rowFits).toBe(true)
        expect(layout.overflow || layout.cardOverflow).toBe(false)
        await expect(section.getByTestId('music-mini-card-rank')).toHaveCount(0)
      }
      await carousel.scrollIntoViewIfNeeded()
      const bounds = await carousel.evaluate(element => {
        const stage = element.querySelector('[data-testid="music-carousel-stage"]')!.getBoundingClientRect()
        const active = element.querySelector('[data-position="active"]')!.getBoundingClientRect()
        const title = element.querySelector('[data-testid="music-carousel-title"]')!
        return { coverWidth: active.width, coverHeight: active.height, height: element.clientHeight,
          visibleCovers: [...element.querySelectorAll('[data-testid="music-carousel-slide"]')].filter(slide => {
            const bounds = slide.getBoundingClientRect()
            return getComputedStyle(slide).visibility === 'visible' && bounds.right > stage.left && bounds.left < stage.right
          }).length,
          centered: Math.abs(active.left + active.width / 2 - stage.left - stage.width / 2) < 1,
          overflow: element.scrollWidth > element.clientWidth + 1 || title.scrollWidth > title.clientWidth + 1,
          titleBelow: title.getBoundingClientRect().top >= active.bottom,
          controlsFit: [...element.querySelectorAll('.music-feature-carousel__arrow')].every(button => {
            const rect = button.getBoundingClientRect()
            return rect.left >= stage.left && rect.right <= stage.right && rect.top >= stage.top && rect.bottom <= stage.bottom
          }) }
      })
      expect(bounds.coverWidth).toBeCloseTo(bounds.coverHeight, 0)
      expect(bounds.height).toBeLessThan(width >= 1024 ? 600 : 400)
      if (width >= 1440) expect(bounds.coverWidth).toBeGreaterThan(320)
      expect(bounds.visibleCovers).toBe(width >= 1024 ? 5 : 3)
      expect(bounds.centered && bounds.titleBelow && bounds.controlsFit).toBe(true)
      expect(bounds.overflow).toBe(false)
      await carousel.hover()
      await carousel.getByTestId('music-carousel-next').click()
      await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
      await carousel.getByTestId('music-carousel-previous').focus()
      await page.keyboard.press('ArrowRight')
      await expect(carousel.locator('[data-position="active"]').getByTestId('content-cover-placeholder')).toBeVisible()
      await carousel.getByTestId('music-carousel-dot').first().click()
      const preview = carousel.locator('[data-position="next"] button')
      await preview.focus()
      await preview.press('Enter')
      await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
      await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
      await carousel.getByTestId('music-carousel-dot').first().click()
      if (width >= 1024) {
        const outer = carousel.locator('[data-position="previous-outer"] button')
        if (width >= 1440) await outer.click()
        else {
          await outer.focus()
          await outer.press('Enter')
        }
        await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[3]!.title)
        await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
        await carousel.getByTestId('music-carousel-dot').first().click()
      }
      await carousel.screenshot({ path: info.outputPath(`music-carousel-${width}-${theme}.png`), scale: 'css' })
      await page.getByTestId('content-discovery-feed').screenshot({ path: info.outputPath(`music-grid-${width}-${theme}.png`), scale: 'css' })
    }
  })
}

test('music carousel supports touch navigation and independent work links', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect(carousel).toBeVisible()
  await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
  if (info.project.name.includes('mobile')) {
    await carousel.scrollIntoViewIfNeeded()
    const client = await page.context().newCDPSession(page)
    const cover = await carousel.getByTestId('music-carousel-cover-link').boundingBox()
    const x = cover!.x + cover!.width / 2
    const y = cover!.y + cover!.height / 2
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 40, y }] })
    for (const offset of [20, 0, -20, -50]) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + offset, y }] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
    await expect(page).toHaveURL(/\/music$/)
    await carousel.getByTestId('music-carousel-previous').click()
    await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
    await client.detach()
  }
  await carousel.getByTestId('music-carousel-title-link').click()
  await expect(page).toHaveURL(url => url.pathname === `/music/${items[0]!.id}`)
  await openMusic(page)
  await page.getByTestId('music-carousel-cover-link').click()
  await expect(page).toHaveURL(url => url.pathname === `/music/${items[0]!.id}`)
})

test('outer album fades out before wrapping and reverses without disappearing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect(carousel).toBeVisible()
  await page.addStyleTag({ content: '.music-feature-carousel__slide.is-repositioning { animation-play-state: paused !important; }' })
  await carousel.hover()
  await carousel.getByTestId('music-carousel-previous').click()

  async function sample(origin: string, time: number) {
    return carousel.locator(`[data-wrap-from="${origin}"]`).evaluate((element, time) => {
      const animation = element.getAnimations().find(animation => (animation as CSSAnimation).animationName?.startsWith('music-preview-wrap'))
      if (!animation) throw new Error(`Missing album wrap animation: ${getComputedStyle(element).animationName}`)
      animation.pause()
      animation.currentTime = time
      const bounds = element.getBoundingClientRect()
      const stage = element.closest('[data-testid="music-carousel-stage"]')!.getBoundingClientRect()
      return {
        opacity: Number(getComputedStyle(element).opacity),
        side: bounds.left + bounds.width / 2 > stage.left + stage.width / 2 ? 'right' : 'left'
      }
    }, time)
  }

  expect(await sample('next-outer', 0)).toEqual({ opacity: 1, side: 'right' })
  const leaving = await sample('next-outer', 90)
  expect(leaving.side).toBe('right')
  expect(leaving.opacity).toBeGreaterThan(0)
  expect(leaving.opacity).toBeLessThan(1)
  expect((await sample('next-outer', 180)).opacity).toBeCloseTo(0, 2)
  const arriving = await sample('next-outer', 270)
  expect(arriving.side).toBe('left')
  expect(arriving.opacity).toBeGreaterThan(0)
  expect(arriving.opacity).toBeLessThan(1)
  expect(await sample('next-outer', 500)).toEqual({ opacity: 1, side: 'left' })

  await carousel.getByTestId('music-carousel-next').click()
  expect(await sample('previous-outer', 0)).toEqual({ opacity: 1, side: 'left' })
  const reverse = await sample('previous-outer', 90)
  expect(reverse.opacity).toBeGreaterThan(0)
  expect(reverse.opacity).toBeLessThan(1)
  expect(await sample('previous-outer', 500)).toEqual({ opacity: 1, side: 'right' })
  await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
  await expect(carousel.getByTestId('music-carousel-cover-link')).toHaveAttribute('href', `/music/${items[0]!.id}`)
  await carousel.locator('[data-position="next-outer"] button').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
})

test('latest music loads in place, retains cards after a failed page and retries the same cursor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mocks(page)
  const cursors: string[] = []
  let failNextPage = true
  const additionalItems = items.slice(0, 3).map((item, index) => ({ ...item, id: String(986000 + index), title: `下一页音乐 ${index + 1}` }))
  await page.route('**/api/content/feed**', async route => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('sort') === 'trending') return fulfill(route, { items: items.slice(0, 5), nextCursor: null, hasMore: false, size: 5 })
    const cursor = query.get('cursor')
    if (!cursor) return fulfill(route, { items, nextCursor: 'music-next-page', hasMore: true, size: 12 })
    cursors.push(cursor)
    if (failNextPage) {
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: 'Temporarily unavailable' }) })
    }
    return fulfill(route, { items: [items.at(-1), ...additionalItems], nextCursor: null, hasMore: false, size: 12 })
  })
  await openMusic(page)
  const grid = page.getByTestId('content-discovery-grid')
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  await page.getByTestId('content-feed-order-latest').click()
  await expect(page.getByTestId('content-feed-order-latest')).toHaveAttribute('aria-current', 'true')
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  await page.getByTestId('content-discovery-sentinel').scrollIntoViewIfNeeded()
  const error = page.getByTestId('content-discovery-load-more-error')
  await expect(error).toBeVisible()
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  failNextPage = false
  await error.getByRole('button', { name: '重试' }).click()
  await expect(error).toHaveCount(0)
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(15)
  expect(await grid.getByTestId('music-mini-card-link').evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual([...items, ...additionalItems].map(item => `/music/${item.id}`))
  await expect(page.getByTestId('content-discovery-sentinel').getByTestId('infinite-scroll-end')).toBeVisible()
  expect(cursors.length).toBeGreaterThanOrEqual(2)
  expect(new Set(cursors)).toEqual(new Set(['music-next-page']))
  await expect(page).toHaveURL(url => url.pathname === '/music' && url.searchParams.get('sort') === 'latest')
})
