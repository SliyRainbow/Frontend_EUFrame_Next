/**
 * 审核台读小说：正文按章加载，修订稿里带着正文的章节不再请求；取回的正文按章缓存；
 * 预览修订稿时对照线上目录标出新章节、改过正文、改过标题的章节；加载失败可以重试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import ReviewLiteraturePreview from '../../../app/components/admin/review/preview/ReviewLiteraturePreview.vue'
import type { LiteratureChapterEntry } from '../../../app/features/content/model/content-article'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

function chapter(id: string, title: string, bodyHtml?: string): LiteratureChapterEntry {
  return { id, title, position: 0, wordCount: 3, publishedAt: null, ...(bodyHtml === undefined ? {} : { bodyHtml }) }
}

function loader(bodies: Record<string, string>) {
  return vi.fn(async (_articleId: string, chapterId: string) => ({ id: chapterId, title: '', bodyHtml: bodies[chapterId] ?? '', wordCount: 1 }))
}

describe('ReviewLiteraturePreview', () => {
  it('loads a chapter body only when it is opened, and only once', async () => {
    const fetchChapter = loader({ 1: '<p>第一章正文</p>', 2: '<p>第二章正文</p>' })
    const wrapper = mount(ReviewLiteraturePreview, {
      props: { articleId: '5', chapters: [chapter('1', '一'), chapter('2', '二')], fetchChapter },
      global
    })
    await flushPromises()

    expect(fetchChapter).toHaveBeenCalledTimes(1)
    expect(fetchChapter).toHaveBeenLastCalledWith('5', '1', expect.any(Object))
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('第一章正文')

    await wrapper.get('[data-testid="review-chapter-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('第二章正文')

    await wrapper.get('[data-testid="review-chapter-0"]').trigger('click')
    await flushPromises()
    expect(fetchChapter).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('第一章正文')
  })

  it('reads the body a revision carries without asking the server, and marks what the revision changed', async () => {
    const fetchChapter = loader({})
    const wrapper = mount(ReviewLiteraturePreview, {
      props: {
        articleId: '5',
        chapters: [chapter('1', '一', '<p>改过的正文</p>'), chapter('2', '第二章'), chapter('', '三', '<p>新的一章</p>'), chapter('4', '四')],
        baseline: [chapter('1', '一'), chapter('2', '二'), chapter('4', '四')],
        fetchChapter
      },
      global
    })
    await flushPromises()

    expect(fetchChapter).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('改过的正文')
    expect(wrapper.get('[data-testid="review-chapter-mark-0"]').text()).toBe('改了正文')
    expect(wrapper.get('[data-testid="review-chapter-mark-1"]').text()).toBe('改了标题')
    expect(wrapper.get('[data-testid="review-chapter-mark-2"]').text()).toBe('新章节')
    expect(wrapper.find('[data-testid="review-chapter-mark-3"]').exists()).toBe(false)
  })

  it('offers a retry when a chapter cannot be loaded', async () => {
    const fetchChapter = vi.fn()
      .mockRejectedValueOnce(new Error('网络断了'))
      .mockResolvedValueOnce({ id: '1', title: '一', bodyHtml: '<p>终于读到了</p>', wordCount: 5 })
    const wrapper = mount(ReviewLiteraturePreview, { props: { articleId: '5', chapters: [chapter('1', '一')], fetchChapter }, global })
    await flushPromises()

    expect(wrapper.text()).toContain('网络断了')
    await wrapper.get('[data-testid="review-chapter-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('终于读到了')
  })

  it('says so when the novel has no chapters', () => {
    const wrapper = mount(ReviewLiteraturePreview, { props: { articleId: '5', chapters: [], fetchChapter: loader({}) }, global })
    expect(wrapper.text()).toContain('这部小说还没有章节')
  })
})
