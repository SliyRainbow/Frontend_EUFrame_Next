import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import ChapterPage from '../../app/pages/literature/[id]/chapters/[chapterId].vue'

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
    tags: [], taxonomy: [], cover: null, author: { id: 7, displayName: '作者', avatarUrl: null },
    stats: { views: 1, likes: 0, comments: 0, favorites: 0 },
    content: {
      kind: 'LITERATURE', wordCount: 300, readingMinutes: 1, chapters: [
        { id: 11, title: '第一章', position: 0, wordCount: 100, publishedAt: '2026-08-01T00:00:00Z' },
        // position 跳过了 1：中间那章还是草稿，读者看到的序号仍是 2
        { id: 12, title: '第二章', position: 2, wordCount: 200, publishedAt: '2026-08-02T00:00:00Z' }
      ]
    }
  }
}

function chapter(next: number | null = null) {
  return {
    id: 12, articleId: 9, position: 2, title: '第二章', bodyHtml: '<p>夜很长。</p>', wordCount: 200,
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
    resetNuxtImportMocks()
    setMockRoute({ params: { id: '9', chapterId: '12' }, path: '/literature/9/chapters/12' })
  })

  it('reads the chapter with its place in the table of contents and links to its neighbours', async () => {
    stubFetch({ '/api/content/articles/9': article, '/api/content/articles/9/chapters/12': () => chapter() })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="literature-chapter-title"]').text()).toBe('第二章')
    expect(wrapper.get('[data-testid="literature-chapter-surface"]').text()).toContain('夜很长。')
    expect(wrapper.text()).toContain('第 2 / 2 章')
    expect(wrapper.get('[data-testid="literature-chapter-previous"]').attributes('href')).toBe('/literature/9/chapters/11')
    expect(wrapper.find('[data-testid="literature-chapter-next"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-chapter-end"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="literature-chapter-work-link"]').attributes('href')).toBe('/literature/9')
    expect(wrapper.find('a[href$="#comments"]').exists()).toBe(false)
  })

  it('toggles the directory, marks the current chapter and closes it with Escape', async () => {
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
    expect(wrapper.get('[data-testid="literature-chapter-next"]').attributes('href')).toBe('/literature/9/chapters/13')
    await wrapper.get('[data-testid="literature-chapter-toc"]').trigger('keydown', { key: 'Escape' })
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    await wrapper.get('[data-testid="literature-chapter-toc-close"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    await wrapper.get('[data-testid="literature-toc-12"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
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
