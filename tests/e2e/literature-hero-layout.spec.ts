import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ locale: 'zh-CN' })

const sizes = [[300, 400], [600, 300], [400, 400]] as const
const books = Array.from({ length: 6 }, (_, index) => {
  const [width, height] = sizes[index % sizes.length]!
  return {
    id: String(983000 + index), authorId: '42', type: 'LITERATURE',
    title: index === 1 ? 'VeryLongTitleWithoutSpacesThatMustStayInsideTheHeroContentArea' : `【短篇／翻译】写给未来的一封信：友情与冒险 ${index + 1}`,
    summary: '一次意外的相遇，让她们踏上了寻找答案的旅途。这段作品简介应保持原有的内容与行数限制。',
    cover: index === 3 ? null : { id: String(index + 1), url: `/hero-cover-${index % 3}.svg`, width, height },
    author: { id: '42', displayName: '作品作者', avatarUrl: null },
    stats: { views: 113, likes: 12, comments: 0, favorites: 0 },
    publishedAt: '2026-11-10T00:00:00Z', tags: ['MLP', '同人', '友情', '日常', '冒险', '一个很长的标签LongTagWithoutSpaces'],
    preview: { kind: 'LITERATURE', wordCount: 7166, readingMinutes: 15 }
  }
})

async function geometry(root: Locator, skeleton = false) {
  return root.evaluate((element, loading) => {
    const frame = element.querySelector(`[data-testid="${loading ? 'literature-popular-skeleton-cover' : 'literature-carousel-frame'}"]`)!.getBoundingClientRect()
    const media = element.querySelector('.literature-feature__media')!.getBoundingClientRect()
    const details = element.querySelector('.literature-feature__details')!.getBoundingClientRect()
    const content = element.querySelector('.literature-feature__content')!.getBoundingClientRect()
    const ranking = element.querySelector('.literature-feature__ranking')!.getBoundingClientRect()
    const footer = element.querySelector('.literature-feature__footer')!
    const footerBounds = footer.getBoundingClientRect()
    return { width: element.clientWidth, height: element.clientHeight, coverWidth: frame.width, coverHeight: frame.height,
      coverFits: frame.left >= media.left && frame.right <= media.right && frame.top >= media.top && frame.bottom <= media.bottom,
      detailsBeside: details.right <= media.left,
      detailsBelow: details.top >= media.bottom,
      rankingVisible: ranking.height > 0,
      rankingBeside: ranking.left >= content.right,
      controlsFit: [...footer.children].every(child => {
        const bounds = child.getBoundingClientRect()
        return bounds.left >= footerBounds.left - 1 && bounds.right <= footerBounds.right + 1
      }),
      overflow: [...element.querySelectorAll<HTMLElement>('.literature-feature__content, .literature-feature__metrics, [data-testid="literature-carousel-title"]')]
        .some(region => region.scrollWidth > region.clientWidth + 1) || element.scrollWidth > element.clientWidth + 1 }
  }, skeleton)
}

async function selectStackedCover(page: Page, card: Locator) {
  const button = card.getByTestId('literature-cover-select')
  await button.scrollIntoViewIfNeeded()
  // 点击后层实际露出的部分；卡片中心位于主封面后方。
  const point = await button.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    for (let y = Math.max(2, bounds.top + 3); y < Math.min(innerHeight - 2, bounds.bottom - 2); y += 3) {
      for (const share of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const x = bounds.left + bounds.width * share
        const target = document.elementFromPoint(x, y)
        if (target && element.contains(target)) return { x, y }
      }
    }
    return null
  })
  expect(point, 'A folded cover should expose a selectable edge').not.toBeNull()
  await page.mouse.click(point!.x, point!.y)
}

for (const scenario of [
  { name: 'wide', desktop: [1440, 1280], mobile: [412] },
  { name: 'medium', desktop: [1024, 900], mobile: [320] },
  { name: 'compact', desktop: [768], mobile: [640] }
]) {
  test(`literature hero matches its loading layout and preserves reading controls (${scenario.name})`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    let releaseFeed!: () => void
    const pendingFeed = new Promise<void>(resolve => { releaseFeed = resolve })
    await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
      await pendingFeed
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items: books, nextCursor: null, hasMore: false, size: 20 } }) })
    })
    await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { dimensions: [] } }) }))
    await page.route('**/hero-cover-*.svg', route => {
      const index = Number(route.request().url().match(/hero-cover-(\d)/)![1])
      const [width, height] = sizes[index]!
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#65577d"/><rect x="8" y="8" width="${width - 16}" height="${height - 16}" rx="20" fill="#e0cbea"/><circle cx="${width / 2}" cy="${height / 2}" r="70" fill="#9c81bc"/></svg>` })
    })
    const widths = info.project.name.includes('mobile') ? scenario.mobile : scenario.desktop
    const loading = new Map<number, Awaited<ReturnType<typeof geometry>>>()
    try {
      await page.goto('/auth/login')
      await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
      const desktop = page.getByTestId('desktop-sidebar-region')
      if (await desktop.isVisible()) await desktop.locator('[data-nav-key="literature"]').click()
      else {
        await page.getByTestId('topbar-mobile-menu').click()
        await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="literature"]').click()
      }
      const skeleton = page.getByTestId('literature-popular-skeleton')
      await expect(skeleton).toBeVisible()
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        const layout = await geometry(skeleton, true)
        expect(layout.rankingVisible).toBe(layout.width >= 1024)
        expect(layout.coverFits && layout.controlsFit).toBe(true)
        expect(layout.width >= 640 ? layout.detailsBeside : layout.detailsBelow).toBe(true)
        expect(layout.coverWidth / layout.coverHeight).toBeCloseTo(3 / 4, 2)
        if (layout.rankingVisible) expect(layout.rankingBeside).toBe(true)
        expect(layout.overflow).toBe(false)
        loading.set(width, layout)
      }
    } finally {
      releaseFeed()
    }
    const hero = page.getByTestId('literature-feature-carousel')
    await expect(hero).toBeVisible()
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        await hero.scrollIntoViewIfNeeded()
        const layout = await geometry(hero)
        expect(layout.rankingVisible).toBe(layout.width >= 1024)
        expect(layout.coverFits && layout.controlsFit).toBe(true)
        expect(layout.width >= 640 ? layout.detailsBeside : layout.detailsBelow).toBe(true)
        expect(layout.coverWidth / layout.coverHeight).toBeCloseTo(3 / 4, 2)
        if (layout.rankingVisible) expect(layout.rankingBeside).toBe(true)
        expect(layout.coverWidth).toBeCloseTo(loading.get(width)!.coverWidth, 0)
        expect(layout.overflow).toBe(false)
        const cards = hero.getByTestId('literature-cover-card')
        await expect(cards).toHaveCount(6)
        await selectStackedCover(page, cards.nth(1))
        await expect(hero.getByTestId('literature-carousel-title')).toHaveText(books[1]!.title)
        await expect(cards.nth(1)).toHaveAttribute('data-expanded', 'true')
        await expect(hero.getByTestId('literature-carousel-frame')).toBeFocused()
        await selectStackedCover(page, cards.first())
        await expect(hero.getByTestId('literature-carousel-title')).toHaveText(books[0]!.title)
        if (width <= 640) expect(layout.height).toBeLessThan(900)
        for (let index = 0; index < sizes.length; index++) {
          const cover = hero.getByTestId('literature-carousel-cover')
          await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
          expect(await cover.evaluate(image => getComputedStyle(image).objectFit)).toBe('cover')
          expect((await geometry(hero)).overflow).toBe(false)
          if (index < sizes.length - 1) {
            await hero.hover()
            await hero.getByTestId('literature-carousel-next').click()
          }
        }
        await hero.getByTestId('literature-carousel-previous').focus()
        await page.keyboard.press('Enter')
        await hero.getByTestId('literature-carousel-previous').click()
        await expect(hero.getByTestId('literature-carousel-frame')).toHaveAttribute('href', `/literature/${books[0]!.id}`)
        await hero.getByTestId('content-card-tags-more').click()
        const tagsPanel = hero.getByTestId('content-card-tags')
        await expect(tagsPanel.locator('a')).toHaveCount(6)
        await expect(tagsPanel).toHaveAttribute('data-expanded', 'true')
        expect((await geometry(hero)).overflow).toBe(false)
        await page.keyboard.press('Escape')
        await expect(tagsPanel).toHaveAttribute('data-expanded', 'false')
        await hero.screenshot({ path: info.outputPath(`hero-${width}-${theme}.png`), scale: 'css' })
        if (layout.rankingVisible) {
          expect(await hero.getByTestId('literature-carousel-rank').evaluateAll(items => items.every(item => {
            const title = item.querySelector('.line-clamp-1')!
            return title.getBoundingClientRect().height <= Number.parseFloat(getComputedStyle(title).lineHeight) + 1
          }))).toBe(true)
          await hero.getByTestId('literature-carousel-rank').nth(5).click()
          await expect(hero.getByTestId('literature-carousel-title')).toHaveText(books[5]!.title)
          await expect(hero.getByTestId('literature-carousel-read')).toHaveAttribute('href', `/literature/${books[5]!.id}`)
          await expect(hero.getByTestId('literature-carousel-rank').nth(5)).toHaveAttribute('aria-pressed', 'true')
          await hero.getByTestId('literature-carousel-rank').first().click()
        }
      }
    }
    for (let index = 0; index < 3; index++) await hero.getByTestId('literature-carousel-next').click()
    await expect(hero.locator('[data-testid="literature-cover-card"][data-expanded="true"]').getByTestId('content-cover-placeholder')).toBeVisible()
    expect((await geometry(hero)).overflow).toBe(false)
    await hero.getByTestId('content-card-tags').locator('a').first().click()
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === 'MLP')
  })
}
