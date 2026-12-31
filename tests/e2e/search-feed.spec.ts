import { expect, test } from '@playwright/test'
import type { ContentSummary } from '../../app/features/content/model/summary'

test.use({ locale: 'zh-CN' })

const types: ContentSummary['type'][] = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME']
const items: ContentSummary[] = Array.from({ length: 25 }, (_, index) => {
  const type = types[index % types.length]!
  return {
    id: String(980000 + index), authorId: '980100', authorNickname: '搜索作者', authorAvatar: '/search-author.svg',
    title: `混合结果 ${index + 1} ${type}`, summary: '各类型共享分区卡片，按搜索结果顺序排列。',
    coverUrl: null, coverWidth: 600, coverHeight: 900, type, rating: 'GENERAL', tags: ['搜索'],
    viewCount: 1200, likeCount: 12, createdAt: '2026-11-05T00:00:00Z', updatedAt: '2026-11-05T00:00:00Z',
    preview: type === 'VIDEO'
      ? { kind: type, durationMs: 125000 }
      : type === 'MUSIC'
        ? { kind: type, artist: '搜索歌手', album: '搜索专辑', durationMs: 185000 }
        : type === 'LITERATURE'
          ? { kind: type, wordCount: 4200, readingMinutes: 21 }
          : type === 'GALLERY'
            ? { kind: type, layoutStyle: 'GRID', aspectRatio: '4:5' }
            : { kind: type, engine: 'Unity' }
  }
})

test('mixed search uses the category cards in a responsive feed and paginates all articles together', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/search-author.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#75678d"/><circle cx="20" cy="20" r="12" fill="#e9d8ac"/></svg>' }))
  const requests: Array<{ type: string, page: number }> = []
  const overviewKeywords: Array<string | null> = []
  await page.route('**/api/v1/search/overview?**', async (route) => {
    overviewKeywords.push(new URL(route.request().url()).searchParams.get('keyword'))
    await route.fulfill({ json: { data: {
      videoCount: 5, musicCount: 5, literatureCount: 5, galleryCount: 5, gameCount: 5, topicCount: 2, userCount: 1
    } } })
  })
  await page.route('**/api/v1/search/result?**', async (route) => {
    const params = new URL(route.request().url()).searchParams
    const type = params.get('type') ?? ''
    const number = Number(params.get('page') ?? 1)
    requests.push({ type, page: number })
    const matching = type === 'ALL' ? items : items.filter(item => item.type === type)
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: {
      content: matching.slice((number - 1) * 20, number * 20), totalElements: matching.length,
      totalPages: Math.ceil(matching.length / 20), number: number - 1, size: 20, first: number === 1, last: number * 20 >= matching.length
    } }) })
  })

  await page.goto('/search?q=' + encodeURIComponent('混合结果'))
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const feed = page.getByTestId('search-content-feed')
  await expect(feed).toHaveAttribute('data-layout-ready', 'true')
  await expect(feed.getByTestId('mixed-content-card')).toHaveCount(20)
  expect(await feed.locator('[data-masonry-cell]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-masonry-cell'))))
    .toEqual(items.slice(0, 20).map(item => item.id))
  for (const card of ['video-card', 'music-mini-card', 'literature-book-card', 'gallery-card', 'game-card']) {
    await expect(feed.getByTestId(card)).toHaveCount(4)
  }
  await expect(feed.getByTestId('music-mini-card-author').first()).toHaveText('搜索作者')
  await expect(feed.getByTestId('music-mini-card-stats').first()).toContainText('1200')
  await expect(feed.getByTestId('music-mini-card-stats').first()).toContainText('12')
  await expect(feed.getByTestId('music-mini-card-avatar').first()).toHaveAttribute('src', '/search-author.svg')
  await expect(feed.getByTestId('music-mini-card').first()).not.toContainText('搜索歌手')
  await expect(feed.getByTestId('music-mini-card-duration').first()).toHaveText('03:05')
  await expect(feed.getByTestId('literature-book-card').first()).toContainText('4200字')
  const crossDomain = page.getByTestId('search-cross-domain-bar')
  const musicTab = page.getByTestId('search-tab-music')
  const musicTabLabel = /音乐\s*5$/
  await expect(crossDomain.getByRole('button', { name: '社区帖子 (2)' })).toBeVisible()
  await expect(musicTab).toHaveText(musicTabLabel)

  const layout = await feed.evaluate((node) => {
    const cells = Array.from(node.querySelectorAll<HTMLElement>('[data-masonry-cell]'))
    const bounds = cells.map(cell => cell.getBoundingClientRect())
    const overlaps = bounds.some((a, index) => bounds.slice(index + 1).some(b =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1))
    return { overlaps, overflow: node.scrollWidth > node.clientWidth + 1,
      columns: new Set(bounds.map(rect => Math.round(rect.left))).size }
  })
  expect(layout.overlaps).toBe(false)
  expect(layout.overflow).toBe(false)
  expect(layout.columns).toBe(info.project.name.includes('mobile') ? 2 : 3)
  expect(await feed.getByTestId('literature-book-card-meta').first().evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('search-mixed-feed.png') })

  await page.getByTestId('search-pagination-next').click()
  await expect(page).toHaveURL(url => url.searchParams.get('page') === '2')
  await expect(feed).toHaveAttribute('data-layout-ready', 'true')
  await expect(feed.getByTestId('mixed-content-card')).toHaveCount(5)
  expect(await feed.locator('[data-masonry-cell]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-masonry-cell'))))
    .toEqual(items.slice(20).map(item => item.id))
  await expect(page.getByTestId('search-pagination-next')).toBeDisabled()
  await expect(crossDomain).toBeVisible()
  await expect(musicTab).toHaveText(musicTabLabel)

  await musicTab.click()
  await expect(page).toHaveURL(url => url.searchParams.get('tab') === 'music' && !url.searchParams.has('page'))
  await expect(page.getByTestId('search-music-list').getByTestId('music-mini-card')).toHaveCount(5)
  await expect(feed).toHaveCount(0)
  await expect(crossDomain).toHaveCount(0)
  await expect(musicTab).toHaveText(musicTabLabel)
  expect(requests).toEqual([{ type: 'ALL', page: 1 }, { type: 'ALL', page: 2 }, { type: 'MUSIC', page: 1 }])
  expect(overviewKeywords).toEqual(['混合结果'])
})
