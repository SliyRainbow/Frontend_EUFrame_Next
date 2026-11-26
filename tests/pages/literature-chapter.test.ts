import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import ChapterPage from '../../app/pages/literature/[id]/chapters/[chapterId].vue'
import {
  READER_PREFERENCES_STORAGE_KEY,
  READING_PROGRESS_STORAGE_KEY
} from '../../app/composables/content/useLiteratureReaderPreferences'

vi.mock('../../app/composables/recommendation/useViewHistoryRecording', () => ({ useViewHistoryRecording: vi.fn() }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    ContentRatingGate: { template: '<div data-testid="rating-gate" />' }
  }
}

// 页面 setup 里有顶层 await（作品与章节并行取），必须挂在 Suspense 下
const Host = defineComponent({ components: { ChapterPage }, template: '<Suspense><ChapterPage /></Suspense>' })

function article() {
  return {
    id: 9, authorId: 7, type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'night', title: '长夜', summary: '',
    bodyHtml: '', rating: 'GENERAL', publishedAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-02T00:00:00Z', version: 1,
    tags: [], taxonomy: [], cover: null, author: { id: 7, displayName: '星光作者', avatarUrl: null },
    stats: { views: 1, likes: 0, comments: 0, favorites: 0 },
    content: {
      kind: 'LITERATURE', wordCount: 300, readingMinutes: 1, chapters: [
        { id: 11, title: '第一章：起风', position: 0, wordCount: 100, publishedAt: '2026-08-01T00:00:00Z' },
        // position 跳过了 1：中间那章还是草稿，读者看到的序号仍是 2
        { id: 12, title: '第二章：归途', position: 2, wordCount: 200, publishedAt: '2026-08-02T00:00:00Z' }
      ]
    }
  }
}

function chapter(next: number | null = null) {
  return {
    id: 12, articleId: 9, position: 2, title: '第二章：归途', bodyHtml: '<p>夜很长。</p>', wordCount: 200,
    publishedAt: '2026-08-02T00:00:00Z', updatedAt: '2026-08-02T00:00:00Z', previousChapterId: 11, nextChapterId: next
  }
}

function apiError(code: number, status = code) {
  return Object.assign(new Error('failed'), { status, data: { code, message: '', data: null } })
}

function stubFetch(routes: Record<string, () => unknown>) {
  const fetch = vi.fn(async (url: string) => {
    const handler = routes[url]
    if (!handler) throw new Error(`unexpected request ${url}`)
    return { code: 200, message: 'ok', data: handler() }
  })
  ;(globalThis as Record<string, unknown>).$fetch = fetch
  return fetch
}

async function mountPage() {
  const wrapper = mount(Host, { global })
  await flushPromises()
  return wrapper
}

describe('literature chapter reader page', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetNuxtImportMocks()
    setMockRoute({ params: { id: '9', chapterId: '12' }, path: '/literature/9/chapters/12' })
  })

  it('reads the chapter with concise metadata, neighbour titles and quiet end notice', async () => {
    stubFetch({ '/api/content/articles/9': article, '/api/content/articles/9/chapters/12': () => chapter() })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="literature-chapter-title"]').text()).toBe('第二章：归途')
    expect(wrapper.get('[data-testid="literature-chapter-surface"]').text()).toContain('夜很长。')
    expect(wrapper.get('[data-testid="literature-chapter-surface"]').text()).not.toContain('星光作者')
    expect(wrapper.text()).toContain('第 2 / 2 章')
    const prev = wrapper.get('[data-testid="literature-chapter-previous"]')
    expect(prev.attributes('href')).toBe('/literature/9/chapters/11')
    expect(prev.text()).toContain('第一章：起风')
    expect(wrapper.find('[data-testid="literature-chapter-next"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-chapter-end"]').text()).toBe('已经是最新一章')
    expect(wrapper.get('[data-testid="literature-chapter-work-link"]').attributes('href')).toBe('/literature/9')
    expect(wrapper.find('a[href$="#comments"]').exists()).toBe(false)

    const progress = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
    expect(progress['9']?.chapterId).toBe('12')
  })

  it('toggles the directory, supports reverse sorting and closes with Escape', async () => {
    stubFetch({ '/api/content/articles/9': article, '/api/content/articles/9/chapters/12': () => chapter(13) })
    const wrapper = await mountPage()

    const toggle = wrapper.get('[data-testid="literature-chapter-toc-open"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBe('literature-chapter-toc-panel')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-toc-12"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="literature-toc-11"]').attributes('aria-current')).toBeUndefined()

    const itemsBefore = wrapper.findAll('[data-testid^="literature-toc-1"]')
    expect(itemsBefore[0]?.attributes('data-testid')).toBe('literature-toc-11')
    expect(itemsBefore[0]?.text()).toContain('01')

    await wrapper.get('[data-testid="literature-chapter-toc-order"]').trigger('click')
    const itemsReversed = wrapper.findAll('[data-testid^="literature-toc-1"]')
    expect(itemsReversed[0]?.attributes('data-testid')).toBe('literature-toc-12')
    expect(itemsReversed[0]?.text()).toContain('02')
    expect(itemsReversed[1]?.text()).toContain('01')

    expect(wrapper.get('[data-testid="literature-chapter-next"]').attributes('href')).toBe('/literature/9/chapters/13')
    await wrapper.get('[data-testid="literature-chapter-toc"]').trigger('keydown', { key: 'Escape' })
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    await wrapper.get('[data-testid="literature-toc-12"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('adjusts reading typography, line spacing and column width without colliding with the directory', async () => {
    stubFetch({ '/api/content/articles/9': article, '/api/content/articles/9/chapters/12': () => chapter() })
    const wrapper = await mountPage()

    const tocToggle = wrapper.get('[data-testid="literature-chapter-toc-open"]')
    const settingsToggle = wrapper.get('[data-testid="literature-chapter-settings-open"]')
    await tocToggle.trigger('click')
    expect(tocToggle.attributes('aria-expanded')).toBe('true')

    await settingsToggle.trigger('click')
    expect(settingsToggle.attributes('aria-expanded')).toBe('true')
    expect(tocToggle.attributes('aria-expanded')).toBe('false')

    await wrapper.get('[data-testid="literature-reader-font-serif"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-size-lg"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-spacing-relaxed"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-width-wide"]').trigger('click')

    const pageRoot = wrapper.get('[data-testid="literature-chapter-page"]')
    expect(pageRoot.attributes('style')).toContain('--reader-font-size: 1.25rem')
    expect(pageRoot.attributes('style')).toContain('--reader-line-height: 2.16')
    expect(pageRoot.attributes('style')).toContain('--reader-max-width: 76rem')

    const persisted = JSON.parse(window.localStorage.getItem(READER_PREFERENCES_STORAGE_KEY) ?? '{}')
    expect(persisted).toEqual({
      fontFamily: 'serif',
      fontSize: 'lg',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    })

    await wrapper.get('[data-testid="literature-reader-reset"]').trigger('click')
    expect(pageRoot.attributes('style')).toContain('--reader-line-height: 1.96')
    expect(pageRoot.attributes('style')).toContain('--reader-max-width: 64rem')
    await wrapper.get('[data-testid="literature-chapter-settings"]').trigger('keydown', { key: 'Escape' })
    expect(settingsToggle.attributes('aria-expanded')).toBe('false')
  })

  it('shows the rating gate when the chapter is above the reader\'s rating', async () => {
    stubFetch({
      '/api/content/articles/9': article,
      '/api/content/articles/9/chapters/12': () => { throw apiError(40331, 403) }
    })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="rating-gate"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-chapter-surface"]').exists()).toBe(false)
  })

  it('says the chapter is gone instead of offering a retry', async () => {
    stubFetch({
      '/api/content/articles/9': article,
      '/api/content/articles/9/chapters/12': () => { throw apiError(404) }
    })
    const wrapper = await mountPage()
    const error = wrapper.get('[data-testid="literature-chapter-error"]')
    expect(error.text()).toContain('章节不存在或已下架')
    expect(error.find('button').exists()).toBe(false)
  })

  it('treats a malformed address as not found without asking the server', async () => {
    setMockRoute({ params: { id: '9', chapterId: 'latest' }, path: '/literature/9/chapters/latest' })
    const fetch = stubFetch({ '/api/content/articles/9': article })
    const wrapper = await mountPage()
    expect(wrapper.get('[data-testid="literature-chapter-error"]').text()).toContain('章节不存在或已下架')
    expect(fetch.mock.calls.map(call => call[0])).not.toContain('/api/content/articles/9/chapters/latest')
  })
})
