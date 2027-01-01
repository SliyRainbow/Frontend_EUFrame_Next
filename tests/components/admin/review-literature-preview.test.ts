/**
 * 审核台读小说：正文按章加载，修订稿里带着正文的章节不再请求；取回的正文按章缓存；
 * 预览修订稿时对照线上目录标出新章节、改过正文、改过标题的章节；加载失败可以重试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import ReviewLiteraturePreview from '../../../app/components/admin/review/preview/ReviewLiteraturePreview.vue'
import type { LiteratureChapterEntry } from '../../../app/features/content/model/article'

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
    expect(wrapper.get('[data-testid="review-chapter-mark-0"]').text()).toBe('正文修改')
    expect(wrapper.get('[data-testid="review-chapter-mark-1"]').text()).toBe('标题修改')
    expect(wrapper.get('[data-testid="review-chapter-mark-2"]').text()).toBe('新增章节')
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
    expect(wrapper.text()).toContain('当前作品暂无章节')
  })

  it('auto-focuses the first changed chapter in a revision, filters changed chapters, diffs online text, and flags chapters', async () => {
    const fetchChapter = loader({ 2: '<p>原版第二章第一段</p><p>结尾</p>' })
    const fetchBatch = vi.fn(async (_articleId: string, ids: string[]) => ids.map(id => ({
      id, title: `第${id}章`, bodyHtml: `<p>批量正文-${id}</p>`, wordCount: 6
    })))

    const wrapper = mount(ReviewLiteraturePreview, {
      props: {
        articleId: '8',
        chapters: [
          chapter('1', '第一章 未改'),
          chapter('2', '第二章 重修', '<p>新版第二章第一段</p><p>结尾</p>'),
          chapter('', '第三章 新加', '<p>新增第三章正文</p>')
        ],
        baseline: [chapter('1', '第一章 未改'), chapter('2', '第二章 重修')],
        fetchChapter,
        fetchBatch
      },
      global
    })
    await flushPromises()

    // 修订稿默认直接聚焦第一个变更章节（第 2 章），无需先拉取未改的第 1 章
    expect(fetchChapter).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('新版第二章第一段')

    // 对比线上改动：拉取第 2 章线上原版并展示段落级差异
    await wrapper.get('[data-testid="review-chapter-diff-toggle"]').trigger('click')
    await flushPromises()
    expect(fetchChapter).toHaveBeenCalledWith('8', '2', expect.any(Object))
    const diffText = wrapper.get('[data-testid="review-chapter-diff"]').text()
    expect(diffText).toContain('原版第二章第一段')
    expect(diffText).toContain('新版第二章第一段')

    // 筛选仅看变更章节
    await wrapper.get('[data-testid="review-literature-filter-changed"]').trigger('click')
    expect(wrapper.find('[data-testid="review-chapter-0"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-chapter-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-chapter-2"]').exists()).toBe(true)

    // 标记问题章节并向父层发出标题列表
    await wrapper.get('[data-testid="review-chapter-flag-1"]').trigger('click')
    expect(wrapper.emitted('flagChapters')?.at(-1)?.[0]).toEqual(['第 2 章《第二章 重修》'])

    // 切回全部章节并开启连续流式审阅：只发一次批量请求取回未缓存章节
    await wrapper.get('[data-testid="review-literature-filter-changed"]').trigger('click')
    await wrapper.get('[data-testid="review-literature-mode-stream"]').trigger('click')
    await flushPromises()
    expect(fetchBatch).toHaveBeenCalledTimes(1)
    expect(fetchBatch).toHaveBeenCalledWith('8', ['1'], expect.any(Object))
    expect(wrapper.get('[data-testid="review-literature-stream"]').text()).toContain('批量正文-1')
  })

  it('surfaces audit radar signals, tracks read chapters in TOC, keeps the paper card free of buttons, and scrolls to top on chapter switch', async () => {
    const fetchChapter = loader({
      1: '<p>短句</p><img src="/api/v1/media/12/content"><a href="https://example.com">外链</a><div data-hide="signin"><p>隐藏</p></div>',
      2: '<p>第二章完整正文</p>'
    })

    const scroller = document.createElement('div')
    scroller.setAttribute('data-testid', 'app-content')
    scroller.scrollTop = 640
    const scrollTo = vi.fn()
    scroller.scrollTo = scrollTo
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      top: 0, bottom: 800, left: 0, right: 1000, width: 1000, height: 800, x: 0, y: 0, toJSON: () => ({})
    })
    document.body.appendChild(scroller)

    const wrapper = mount(ReviewLiteraturePreview, {
      attachTo: scroller,
      props: {
        articleId: '19',
        introHtml: '<p>作者导读说明</p>',
        chapters: [chapter('1', '第一章 巡检'), { ...chapter('2', '第二章 续篇'), wordCount: 180 }],
        fetchChapter
      },
      global
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="review-literature-foreword"]').text()).toContain('作者导读说明')
    expect(wrapper.find('[data-testid="review-chapter-radar-short"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-chapter-radar-image"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-chapter-radar-link"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-chapter-radar-hidden"]').exists()).toBe(true)

    // 纸张卡片内部仅含章节标题与正文，无操作按钮与冗余全书统计
    const readerCard = wrapper.get('.review-novel__reader')
    expect(readerCard.find('[data-testid^="review-chapter-flag-"]').exists()).toBe(false)
    expect(readerCard.text()).not.toContain('第 1 章')
    expect(wrapper.get('[data-testid="review-chapter-0"]').attributes('data-read')).toBe('true')
    expect(wrapper.get('[data-testid="review-chapter-1"]').attributes('data-read')).toBeUndefined()

    // 模拟已滚至章末（工具栏滚出视口上方），点击「下一章」后自动回滚到阅读舞台顶部
    const barHost = wrapper.get('.review-novel__bar-host').element
    vi.spyOn(barHost, 'getBoundingClientRect').mockReturnValue({
      top: -420, bottom: -380, left: 0, right: 1000, width: 1000, height: 40, x: 0, y: -420, toJSON: () => ({})
    })
    await wrapper.get('[data-testid="review-chapter-next"]').trigger('click')
    await flushPromises()

    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 210 }))
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('第二章完整正文')
    expect(wrapper.get('[data-testid="review-chapter-1"]').attributes('data-read')).toBe('true')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
    await flushPromises()
    expect(wrapper.get('[data-testid="review-chapter-body"]').text()).toContain('短句')

    wrapper.unmount()
    scroller.remove()
  })

  it('attaches capture-phase pointerdown listeners only while TOC or typography popovers are open and dismisses on outside clicks', async () => {
    const fetchChapter = loader({ 1: '<p>第一章正文</p>', 2: '<p>第二章正文</p>' })
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const wrapper = mount(ReviewLiteraturePreview, {
      attachTo: document.body,
      props: { articleId: '5', chapters: [chapter('1', '一'), chapter('2', '二')], fetchChapter },
      global
    })
    await flushPromises()

    try {
      // Closed on mount: no document pointerdown listener attached
      expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

      const tocToggle = wrapper.get('[data-testid="review-literature-toc-toggle"]')
      const typoToggle = wrapper.get('[data-testid="review-literature-typography-toggle"]')
      const body = wrapper.get('[data-testid="review-chapter-body"]')

      // Open TOC -> attaches capture listener
      await tocToggle.trigger('click')
      expect(tocToggle.attributes('aria-expanded')).toBe('true')
      expect(addSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(1)

      // Clicking inside TOC toggle or popover does not dismiss
      tocToggle.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      wrapper.get('[data-testid="review-chapter-0"]').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(tocToggle.attributes('aria-expanded')).toBe('true')

      // Clicking outside dismisses TOC and removes listener
      body.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(tocToggle.attributes('aria-expanded')).toBe('false')
      expect(removeSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(1)

      // Open typography -> attaches capture listener
      await typoToggle.trigger('click')
      expect(typoToggle.attributes('aria-expanded')).toBe('true')
      expect(addSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(2)

      // Clicking inside typography toggle or popover does not dismiss
      typoToggle.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      wrapper.get('[data-testid="review-literature-typography-panel"]').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(typoToggle.attributes('aria-expanded')).toBe('true')

      // Clicking outside dismisses typography and removes listener
      body.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(typoToggle.attributes('aria-expanded')).toBe('false')
      expect(removeSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(2)
    } finally {
      wrapper.unmount()
      addSpy.mockRestore()
      removeSpy.mockRestore()
    }
  })
})
