import { expect, test, type Locator, type Page } from '@playwright/test'
import { themeColors } from '../../app/features/theme/model/theme-palette'

test.use({ locale: 'zh-CN' })

const games = Array.from({ length: 6 }, (_, index) => ({
  id: String(984000 + index), authorId: '42', type: 'GAME',
  title: index === 1 ? 'VeryLongGameTitleWithoutSpacesThatMustStayWithinTheShowcase' : `【汉化／Win&Mac】小马调查员：友情与冒险的故事 ${index + 1}`,
  summary: '在充满谜团的小镇中，与朋友一起寻找线索。这段简介只在桌面展示。',
  cover: index === 5 ? null : { id: String(index + 1), url: '/game-hero-cover.svg', width: 800, height: 450 },
  author: { id: '42', displayName: '作品发布者', avatarUrl: null },
  stats: { views: 302, likes: 1, comments: 0, favorites: 0 },
  publishedAt: '2026-11-10T00:00:00Z', tags: index === 5 ? [] : ['单人', '冒险', '文字冒险', '汉化', '很长的标签LongTagWithoutSpaces'],
  preview: { kind: 'GAME', engine: 'Unity' }
}))

async function openGames(page: Page) {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('[data-nav-key="games"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="games"]').click()
  }
}

async function geometry(root: Locator) {
  return root.evaluate(element => {
    const media = element.querySelector('.game-showcase__media')!.getBoundingClientRect()
    const details = element.querySelector('.game-showcase__details')!.getBoundingClientRect()
    const bounds = element.getBoundingClientRect()
    const footer = element.querySelector('.game-showcase__footer')!.getBoundingClientRect()
    return { width: element.clientWidth, height: bounds.height, mediaWidth: media.width,
      mediaHeight: media.height, compact: details.top >= media.bottom - 1, detailsGap: details.top - media.bottom,
      contained: details.left >= bounds.left - 1 && details.right <= bounds.right + 1
        && details.top >= bounds.top - 1 && details.bottom <= bounds.bottom + 1,
      mediaContained: media.left >= bounds.left && media.right <= bounds.right && media.top >= bounds.top && media.bottom <= bounds.bottom,
      footerContained: footer.left >= details.left && footer.right <= details.right && footer.bottom <= details.bottom,
      overflow: element.scrollWidth > element.clientWidth + 1
        || element.querySelector<HTMLElement>('.game-showcase__details')!.scrollWidth > details.width + 1 }
  })
}

async function contrast(root: Locator, selector: string) {
  return root.evaluate((element, target) => {
    const label = element.querySelector(target)!
    const panel = element.querySelector('.game-showcase__details')!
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
    const style = getComputedStyle(label)
    const foreground = color(style.color)
    const background = color(target.includes('content-card-tags') ? style.backgroundColor : getComputedStyle(panel).backgroundColor)
    const a = luminance(foreground)
    const b = luminance(background)
    return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), alpha: background[3] }
  }, selector)
}

test('game hero uses readable theme colors, shared tags and a single compact mobile presentation', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let releaseFeed!: () => void
  const pendingFeed = new Promise<void>(resolve => { releaseFeed = resolve })
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
    await pendingFeed
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items: games, nextCursor: null, hasMore: false, size: 20 } }) })
  })
  await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
  await page.route('**/game-hero-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="white"/><circle cx="400" cy="100" r="90" fill="#d0c2e8"/></svg>' }))
  const widths = info.project.name.includes('mobile') ? [412, 320, 768] : [1440, 1280, 1024]
  const loading = new Map<number, Awaited<ReturnType<typeof geometry>>>()
  try {
    await openGames(page)
    const skeleton = page.getByTestId('games-popular-skeleton')
    await expect(skeleton).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      const layout = await geometry(skeleton)
      expect(layout.compact).toBe(layout.width < 896)
      expect(layout.contained).toBe(true)
      expect(layout.mediaContained && layout.footerContained).toBe(true)
      expect(await page.getByTestId('content-discovery-skeleton').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length))
        .toBe(width >= 1280 ? 4 : width >= 1024 ? 3 : 2)
      loading.set(width, layout)
    }
  } finally {
    releaseFeed()
  }
  const hero = page.getByTestId('game-feature-showcase')
  await expect(hero).toBeVisible()
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /light/)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await hero.scrollIntoViewIfNeeded()
      const layout = await geometry(hero)
      expect(layout.overflow).toBe(false)
      expect(layout.contained).toBe(true)
      expect(layout.compact).toBe(layout.width < 896)
      expect(layout.mediaWidth).toBeCloseTo(loading.get(width)!.mediaWidth, 0)
      expect(layout.mediaHeight).toBeCloseTo(loading.get(width)!.mediaHeight, 0)
      await expect(hero.getByTestId('game-showcase-title')).toHaveCount(1)
      await expect(hero.getByTestId('content-card-tags')).toBeVisible()
      const titleContrast = await contrast(hero, '[data-testid="game-showcase-title"]')
      expect(titleContrast.alpha).toBe(255)
      expect(titleContrast.ratio).toBeGreaterThanOrEqual(4.5)
      const grid = page.getByTestId('content-discovery-grid')
      expect(await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length))
        .toBe(width >= 1280 ? 4 : width >= 1024 ? 3 : 2)
      expect(await grid.getByTestId('game-card').evaluateAll(cards => cards.every(card => {
        const bounds = card.getBoundingClientRect()
        return card.scrollWidth <= card.clientWidth + 1 && [...card.querySelectorAll('[data-testid="content-card-tags"], [data-testid="game-card-meta"]')]
          .every(region => region.scrollWidth <= region.clientWidth + 1 && region.getBoundingClientRect().right <= bounds.right + 1)
      }))).toBe(true)
      if (layout.compact) {
        expect(layout.mediaContained && layout.footerContained).toBe(true)
        expect(layout.detailsGap).toBeGreaterThanOrEqual(0)
        expect(layout.height).toBeLessThan(layout.mediaHeight + 190)
        await expect(hero.getByTestId('game-showcase-selections')).toBeHidden()
        await expect(hero.getByTestId('game-showcase-meta')).toBeHidden()
        const previous = hero.getByTestId('game-showcase-previous')
        const next = hero.getByTestId('game-showcase-next')
        for (const button of [previous, next]) {
          await expect(button).toBeVisible()
          await expect(button).toHaveCSS('opacity', '1')
          await expect(button).toHaveCSS('pointer-events', 'auto')
        }
        expect(await hero.locator('.game-showcase__footer').evaluate(element => {
          const footer = element.getBoundingClientRect()
          return [...element.querySelectorAll('button')].every(control => {
            const bounds = control.getBoundingClientRect()
            return bounds.left >= footer.left && bounds.right <= footer.right && bounds.top >= footer.top && bounds.bottom <= footer.bottom
          })
        })).toBe(true)
        await next.click()
        await expect(hero.getByTestId('game-showcase-title')).toHaveText(games[1]!.title)
        await expect(hero.getByTestId('game-showcase-pagination-dot').nth(1)).toHaveAttribute('aria-pressed', 'true')
        await previous.click()
        await expect(hero.getByTestId('game-showcase-title')).toHaveText(games[0]!.title)
        await hero.getByTestId('game-showcase-pagination-dot').nth(5).focus()
        await page.keyboard.press('Enter')
        await expect(hero.getByTestId('game-showcase-title')).toHaveText(games[5]!.title)
        await expect(hero.getByTestId('game-showcase-media').getByTestId('content-cover-placeholder')).toBeVisible()
        await expect(hero.getByTestId('content-card-tags')).toHaveCount(0)
        await hero.getByTestId('game-showcase-pagination-dot').first().click()
      } else {
        await expect(hero.getByTestId('game-showcase-selections')).toBeVisible()
        await expect(hero.getByTestId('game-showcase-pagination')).toBeHidden()
        for (const selector of ['[data-testid="game-showcase-title"]', '[data-testid="game-showcase-meta"]']) {
          const actual = await contrast(hero, selector)
          expect(actual.alpha).toBe(255)
          expect(actual.ratio).toBeGreaterThanOrEqual(4.5)
        }
        await hero.getByTestId('game-showcase-media').hover()
        await hero.getByTestId('game-showcase-next').click()
        await expect(hero.getByTestId('game-showcase-title')).toHaveText(games[1]!.title)
        expect((await geometry(hero)).overflow).toBe(false)
        await hero.getByTestId('game-showcase-thumbnail').first().click()
      }
      expect((await contrast(hero, '[data-testid="content-card-tags"] a')).ratio).toBeGreaterThanOrEqual(4.5)
      await hero.getByTestId('content-card-tags-more').click()
      const panel = hero.getByTestId('content-card-tags')
      await expect(panel.locator('a')).toHaveCount(5)
      await expect(panel).toHaveAttribute('data-expanded', 'true')
      expect((await geometry(hero)).contained).toBe(true)
      expect((await geometry(hero)).overflow).toBe(false)
      await page.keyboard.press('Escape')
      await expect(panel).toHaveAttribute('data-expanded', 'false')
      await hero.screenshot({ path: info.outputPath(`game-hero-${width}-${theme}.png`), scale: 'css' })
      if (width <= 412) await grid.screenshot({ path: info.outputPath(`game-grid-${width}-${theme}.png`), scale: 'css' })
    }
  }
  const colors = themeColors({ primary: '#008577', secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD' })!
  await page.addStyleTag({ content: Object.entries(colors).map(([mode, values]) =>
    `:root${mode === 'dark' ? '.dark' : ':not(.dark)'}{${Object.entries(values).map(([key, value]) => `--md-sys-color-${key}:${value}`).join(';')}}`
  ).join('') })
  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /light/)
    expect((await contrast(hero, '[data-testid="game-showcase-title"]')).ratio).toBeGreaterThanOrEqual(4.5)
    expect((await contrast(hero, '[data-testid="content-card-tags"] a')).ratio).toBeGreaterThanOrEqual(4.5)
  }
  const tag = hero.getByTestId('content-card-tags').locator('a').first()
  await tag.click()
  await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === '单人')
  await openGames(page)
  await page.getByTestId('game-showcase-title-link').click()
  await expect(page).toHaveURL(url => url.pathname === `/games/${games[0]!.id}`)
})
