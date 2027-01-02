import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { httpFailure } from '../fixtures/api-problem'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute, useState } from '#imports'
import ChapterPage from '../../app/pages/literature/[id]/chapters/[chapterId].vue'
import {
  READER_PREFERENCES_STORAGE_KEY,
  READING_PROGRESS_LOCAL_DEBOUNCE_MS,
  READING_PROGRESS_STORAGE_KEY,
  READING_PROGRESS_SYNC_THROTTLE_MS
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
    id: 9, authorId: 7, type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', title: '长夜', summary: '',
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

function stubFetch(routes: Record<string, () => unknown>) {
  const fetch = vi.fn(async (url: string) => {
    const handler = routes[url]
    if (!handler) throw new Error(`unexpected request ${url}`)
    return { data: handler() }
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
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter() })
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
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter(13) })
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

  it('adjusts reading theme, typography, line spacing and column width without colliding with the directory', async () => {
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter() })
    const wrapper = await mountPage()

    const pageRoot = wrapper.get('[data-testid="literature-chapter-page"]')
    expect(pageRoot.attributes('data-reader-theme')).toBe('default')

    const tocToggle = wrapper.get('[data-testid="literature-chapter-toc-open"]')
    const settingsToggle = wrapper.get('[data-testid="literature-chapter-settings-open"]')
    await tocToggle.trigger('click')
    expect(tocToggle.attributes('aria-expanded')).toBe('true')

    await settingsToggle.trigger('click')
    expect(settingsToggle.attributes('aria-expanded')).toBe('true')
    expect(tocToggle.attributes('aria-expanded')).toBe('false')

    expect(wrapper.get('[data-testid="literature-reader-theme-default"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('[data-testid="literature-reader-theme-sepia"]').trigger('click')
    expect(wrapper.get('[data-testid="literature-reader-theme-sepia"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="literature-reader-theme-default"]').attributes('aria-pressed')).toBe('false')
    expect(pageRoot.attributes('data-reader-theme')).toBe('sepia')
    expect(pageRoot.attributes('style')).toContain('--reader-surface:')
    expect(pageRoot.attributes('style')).toContain('--reader-on-surface:')

    await wrapper.get('[data-testid="literature-reader-font-serif"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-size-lg"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-spacing-relaxed"]').trigger('click')
    await wrapper.get('[data-testid="literature-reader-width-wide"]').trigger('click')

    expect(pageRoot.attributes('style')).toContain('--reader-font-size: 1.25rem')
    expect(pageRoot.attributes('style')).toContain('--reader-line-height: 2.16')
    expect(pageRoot.attributes('style')).toContain('--reader-max-width: 76rem')

    const persisted = JSON.parse(window.localStorage.getItem(READER_PREFERENCES_STORAGE_KEY) ?? '{}')
    expect(persisted).toEqual({
      fontFamily: 'serif',
      fontSize: 'lg',
      lineSpacing: 'relaxed',
      pageWidth: 'wide',
      theme: 'sepia'
    })

    await wrapper.get('[data-testid="literature-reader-reset"]').trigger('click')
    expect(pageRoot.attributes('data-reader-theme')).toBe('default')
    expect(pageRoot.attributes('style')).not.toContain('--reader-surface:')
    expect(pageRoot.attributes('style')).toContain('--reader-line-height: 1.96')
    expect(pageRoot.attributes('style')).toContain('--reader-max-width: 64rem')
    await wrapper.get('[data-testid="literature-chapter-settings"]').trigger('keydown', { key: 'Escape' })
    expect(settingsToggle.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('dismisses TOC and settings popovers on outside pointerdown in capture phase while ignoring inside clicks', async () => {
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter() })
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const wrapper = mount(Host, { attachTo: document.body, global })
    await flushPromises()

    try {
      expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

      const tocToggle = wrapper.get('[data-testid="literature-chapter-toc-open"]')
      const settingsToggle = wrapper.get('[data-testid="literature-chapter-settings-open"]')
      const surface = wrapper.get('[data-testid="literature-chapter-surface"]')

      await tocToggle.trigger('click')
      expect(tocToggle.attributes('aria-expanded')).toBe('true')
      expect(addSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(1)

      // Clicking inside toggle or TOC panel must not dismiss
      tocToggle.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      wrapper.get('[data-testid="literature-chapter-toc"]').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(tocToggle.attributes('aria-expanded')).toBe('true')

      // Clicking outside dismisses TOC and removes capture listener
      surface.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(tocToggle.attributes('aria-expanded')).toBe('false')
      expect(removeSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(1)

      await settingsToggle.trigger('click')
      expect(settingsToggle.attributes('aria-expanded')).toBe('true')
      expect(addSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(2)

      // Clicking inside settings toggle or settings panel must not dismiss
      settingsToggle.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      wrapper.get('[data-testid="literature-chapter-settings"]').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(settingsToggle.attributes('aria-expanded')).toBe('true')

      // Clicking outside dismisses settings and removes capture listener
      surface.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(settingsToggle.attributes('aria-expanded')).toBe('false')
      expect(removeSpy.mock.calls.filter(([type, , capture]) => type === 'pointerdown' && capture === true)).toHaveLength(2)
    } finally {
      wrapper.unmount()
      addSpy.mockRestore()
      removeSpy.mockRestore()
    }
  })

  it('hydrates legacy reader preferences missing theme as default', async () => {
    window.localStorage.setItem(READER_PREFERENCES_STORAGE_KEY, JSON.stringify({
      fontFamily: 'serif',
      fontSize: 'lg',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    }))
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter() })
    const wrapper = await mountPage()

    const pageRoot = wrapper.get('[data-testid="literature-chapter-page"]')
    expect(pageRoot.attributes('data-reader-theme')).toBe('default')
    expect(pageRoot.attributes('style')).toContain('--reader-font-size: 1.25rem')
    expect(pageRoot.attributes('style')).not.toContain('--reader-surface:')
    wrapper.unmount()
  })

  it('navigates between chapters with ArrowLeft and ArrowRight and respects all guards', async () => {
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter(13) })
    const wrapper = await mountPage()

    // ArrowLeft navigates to previousPath, ArrowRight navigates to nextPath
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    expect(navigateTo).toHaveBeenCalledWith('/literature/9/chapters/11')
    vi.mocked(navigateTo).mockClear()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(navigateTo).toHaveBeenCalledWith('/literature/9/chapters/13')
    vi.mocked(navigateTo).mockClear()

    // Modifier keys are ignored
    for (const mod of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true, ...mod }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, ...mod }))
    }
    expect(navigateTo).not.toHaveBeenCalled()

    // defaultPrevented events are ignored
    const prevented = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true })
    prevented.preventDefault()
    window.dispatchEvent(prevented)
    expect(navigateTo).not.toHaveBeenCalled()

    // Editable fields (input, textarea, select, contenteditable) are ignored
    for (const tag of ['input', 'textarea', 'select'] as const) {
      const el = document.createElement(tag)
      document.body.appendChild(el)
      el.focus()
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
      document.body.removeChild(el)
    }
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    document.body.appendChild(editable)
    editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    document.body.removeChild(editable)
    expect(navigateTo).not.toHaveBeenCalled()

    // Open TOC or settings popover suppresses arrow navigation
    await wrapper.get('[data-testid="literature-chapter-toc-open"]').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    expect(navigateTo).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="literature-chapter-toc-open"]').trigger('click')

    await wrapper.get('[data-testid="literature-chapter-settings-open"]').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(navigateTo).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="literature-chapter-settings-open"]').trigger('click')

    // Open native <dialog open> suppresses arrow navigation (e.g., ImageLightbox)
    const nativeDialog = document.createElement('dialog')
    nativeDialog.setAttribute('open', '')
    document.body.appendChild(nativeDialog)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    document.body.removeChild(nativeDialog)
    expect(navigateTo).not.toHaveBeenCalled()

    // Open ARIA modal dialog suppresses arrow navigation
    const ariaDialog = document.createElement('div')
    ariaDialog.setAttribute('role', 'dialog')
    ariaDialog.setAttribute('aria-modal', 'true')
    document.body.appendChild(ariaDialog)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    document.body.removeChild(ariaDialog)
    expect(navigateTo).not.toHaveBeenCalled()

    // Listener is cleaned up on unmount
    wrapper.unmount()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('ignores arrow-key navigation when target chapter path is empty or chapter is not ready', async () => {
    // Last chapter has no nextPath
    stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter(null) })
    const wrapper = await mountPage()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(navigateTo).not.toHaveBeenCalled()
    wrapper.unmount()

    // Not-ready (404 error) state ignores arrow keys
    stubFetch({
      '/api/v1/content/articles/9': article,
      '/api/v1/content/articles/9/chapters/12': () => { throw httpFailure(404, 'api.not_found') }
    })
    const errWrapper = await mountPage()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(navigateTo).not.toHaveBeenCalled()
    errWrapper.unmount()
  })

  it('shows the rating gate when the chapter is above the reader\'s rating', async () => {
    stubFetch({
      '/api/v1/content/articles/9': article,
      '/api/v1/content/articles/9/chapters/12': () => { throw httpFailure(403, 'content.rating_restricted') }
    })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="rating-gate"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-chapter-surface"]').exists()).toBe(false)
  })

  it('says the chapter is gone instead of offering a retry', async () => {
    stubFetch({
      '/api/v1/content/articles/9': article,
      '/api/v1/content/articles/9/chapters/12': () => { throw httpFailure(404, 'api.not_found') }
    })
    const wrapper = await mountPage()
    const error = wrapper.get('[data-testid="literature-chapter-error"]')
    expect(error.text()).toContain('章节不存在或已下架')
    expect(error.find('button').exists()).toBe(false)
  })

  it('treats a malformed address as not found without asking the server', async () => {
    setMockRoute({ params: { id: '9', chapterId: 'latest' }, path: '/literature/9/chapters/latest' })
    const fetch = stubFetch({ '/api/v1/content/articles/9': article })
    const wrapper = await mountPage()
    expect(wrapper.get('[data-testid="literature-chapter-error"]').text()).toContain('章节不存在或已下架')
    expect(fetch.mock.calls.map(call => call[0])).not.toContain('/api/v1/content/articles/9/chapters/latest')
  })

  it('restores saved vertical scroll ratio when reopening the saved chapter and resets to top for a different chapter', async () => {
    vi.useFakeTimers()
    try {
      const ScrolledHost = defineComponent({
        components: { ChapterPage },
        template: '<div data-testid="app-content"><Suspense><ChapterPage /></Suspense></div>'
      })

      // 1) Reopen saved chapter 12 with scrollRatio 0.5 -> restores scrollTop to 500
      window.localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify({
        9: { chapterId: '12', scrollRatio: 0.5, updatedAt: 5000 }
      }))
      stubFetch({ '/api/v1/content/articles/9': article, '/api/v1/content/articles/9/chapters/12': () => chapter() })
      const wrapper = mount(ScrolledHost, { global })
      const scroller = wrapper.get('[data-testid="app-content"]').element as HTMLElement
      Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1800 })
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 800 })
      await flushPromises()

      expect(scroller.scrollTop).toBe(500)
      const afterRestore = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
      expect(afterRestore['9']?.scrollRatio).toBe(0.5)

      // Rapid scroll bursts coalesce into one animation frame and debounce localStorage writes
      const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
      try {
        scroller.scrollTop = 600
        scroller.dispatchEvent(new Event('scroll'))
        scroller.scrollTop = 700
        scroller.dispatchEvent(new Event('scroll'))
        scroller.scrollTop = 750
        scroller.dispatchEvent(new Event('scroll'))
        expect(setItemSpy).not.toHaveBeenCalled()

        vi.advanceTimersToNextFrame()
        expect(setItemSpy).not.toHaveBeenCalled()

        vi.advanceTimersByTime(READING_PROGRESS_LOCAL_DEBOUNCE_MS)
        expect(setItemSpy).toHaveBeenCalledTimes(1)
        const afterScroll = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
        expect(afterScroll['9']?.scrollRatio).toBe(0.75)
      } finally {
        setItemSpy.mockRestore()
      }
      wrapper.unmount()

      // 2) Open a different chapter (11) manually -> starts at top (0) and saves chapter 11
      setMockRoute({ params: { id: '9', chapterId: '11' }, path: '/literature/9/chapters/11' })
      stubFetch({
        '/api/v1/content/articles/9': article,
        '/api/v1/content/articles/9/chapters/11': () => ({
          ...chapter(12), id: 11, position: 0, title: '第一章：起风', previousChapterId: null
        })
      })
      const wrapperOther = mount(ScrolledHost, { global })
      const scrollerOther = wrapperOther.get('[data-testid="app-content"]').element as HTMLElement
      Object.defineProperty(scrollerOther, 'scrollHeight', { configurable: true, value: 1800 })
      Object.defineProperty(scrollerOther, 'clientHeight', { configurable: true, value: 800 })
      scrollerOther.scrollTop = 400
      await flushPromises()

      expect(scrollerOther.scrollTop).toBe(0)
      const afterSwitch = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
      expect(afterSwitch['9']?.chapterId).toBe('11')
      expect(afterSwitch['9']?.scrollRatio).toBe(0)
      wrapperOther.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('syncs throttled scroll progress and flushes on pagehide for signed-in readers', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T10:00:00.000Z'))
    try {
      useState<{ id: string } | null>('auth-session-user', () => null).value = { id: '7' }
      const putCalls: Array<{ body: unknown }> = []
      const fetch = vi.fn(async (url: string, options?: { method?: string, body?: unknown }) => {
        if (url === '/api/v1/content/articles/9') return { data: article() }
        if (url === '/api/v1/content/articles/9/chapters/12') return { data: chapter() }
        if (url === '/api/v1/content/articles/9/reading/progress') {
          if (options?.method === 'PUT') {
            putCalls.push({ body: options.body })
            const body = options.body as { chapterId: string, scrollRatio: number, updatedAt?: string }
            return {
              data: {
                articleId: '9',
                chapterId: body.chapterId,
                scrollRatio: body.scrollRatio,
                updatedAt: body.updatedAt ?? '2026-12-29T10:00:00.000Z'
              }
            }
          }
          return {
            data: {
              articleId: '9',
              chapterId: '12',
              scrollRatio: 0.25,
              updatedAt: '2026-12-29T09:55:00.000Z'
            }
          }
        }
        throw new Error(`unexpected request ${url}`)
      })
      ;(globalThis as Record<string, unknown>).$fetch = fetch

      const ScrolledHost = defineComponent({
        components: { ChapterPage },
        template: '<div data-testid="app-content"><Suspense><ChapterPage /></Suspense></div>'
      })
      const wrapper = mount(ScrolledHost, { global })
      const scroller = wrapper.get('[data-testid="app-content"]').element as HTMLElement
      Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1800 })
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 800 })
      await flushPromises()

      // Restored from server scrollRatio 0.25 -> scrollTop 250
      expect(scroller.scrollTop).toBe(250)
      expect(putCalls).toHaveLength(0)

      // Rapid scroll events are coalesced per animation frame and throttled
      scroller.scrollTop = 400
      scroller.dispatchEvent(new Event('scroll'))
      expect(putCalls).toHaveLength(0)
      vi.advanceTimersToNextFrame()
      expect(putCalls).toHaveLength(1)
      expect(putCalls[0]!.body).toMatchObject({ chapterId: '12', scrollRatio: 0.4 })

      vi.advanceTimersByTime(500)
      scroller.scrollTop = 600
      scroller.dispatchEvent(new Event('scroll'))
      vi.advanceTimersToNextFrame()
      expect(putCalls).toHaveLength(1)

      // pagehide flushes immediately without waiting for throttle window or debounce timer
      window.dispatchEvent(new Event('pagehide'))
      await flushPromises()
      expect(putCalls).toHaveLength(2)
      expect(putCalls[1]!.body).toMatchObject({ chapterId: '12', scrollRatio: 0.6 })
      expect(JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')['9']).toMatchObject({
        chapterId: '12',
        scrollRatio: 0.6
      })

      // Advancing past throttle window after flush does not emit duplicate PUT
      vi.advanceTimersByTime(READING_PROGRESS_SYNC_THROTTLE_MS)
      await flushPromises()
      expect(putCalls).toHaveLength(2)

      // visibilitychange -> hidden flushes pending scroll progress immediately even before rAF fires
      scroller.scrollTop = 800
      scroller.dispatchEvent(new Event('scroll'))
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      try {
        document.dispatchEvent(new Event('visibilitychange'))
        await flushPromises()
        expect(putCalls).toHaveLength(3)
        expect(putCalls[2]!.body).toMatchObject({ chapterId: '12', scrollRatio: 0.8 })
        expect(JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')['9']).toMatchObject({
          chapterId: '12',
          scrollRatio: 0.8
        })
      } finally {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      }
      wrapper.unmount()
    } finally {
      useState<{ id: string } | null>('auth-session-user', () => null).value = null
      vi.useRealTimers()
    }
  })

  it('lazy-loads work comments only when expanded, toggles open/closed, and caches fetched comments', async () => {
    const workWithComments = () => ({
      ...article(),
      stats: { views: 1, likes: 0, comments: 2, favorites: 0 }
    })
    let commentFetchCount = 0
    const fetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/content/articles/9') return { data: workWithComments() }
      if (url === '/api/v1/content/articles/9/chapters/12') return { data: chapter() }
      if (url.startsWith('/api/v1/interaction/articles/9/comments?')) {
        commentFetchCount += 1
        return {
          data: {
            items: [
              {
                id: 501,
                userId: 33,
                author: '紫悦读者',
                avatarUrl: null,
                content: '这一章的收尾很有力量！',
                createdAt: '2026-08-03T10:00:00Z',
                likes: 4,
                liked: false,
                replyToUserId: null,
                replyToUser: null,
                children: [],
                childCount: 0
              }
            ],
            nextCursor: null,
            hasMore: false
          }
        }
      }
      if (url.startsWith('/api/v1/decorations/appearances')) {
        return { data: {} }
      }
      throw new Error(`unexpected request ${url}`)
    })
    ;(globalThis as Record<string, unknown>).$fetch = fetch

    const wrapper = await mountPage()
    const toggle = wrapper.get('[data-testid="literature-chapter-comments-toggle"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBeUndefined()
    expect(wrapper.get('[data-testid="literature-chapter-comments-count"]').text()).toBe('2')
    expect(wrapper.find('[data-testid="literature-chapter-comments-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-panel"]').exists()).toBe(false)
    expect(commentFetchCount).toBe(0)

    // Expand comments -> fetches work comments for article 9 and mounts CommentPanel
    await toggle.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('aria-controls')).toBe('literature-chapter-comments-panel')
    expect(wrapper.get('[data-testid="literature-chapter-comments-panel"]').attributes('id')).toBe('literature-chapter-comments-panel')
    expect(commentFetchCount).toBe(1)
    expect(fetch.mock.calls.some(call => String(call[0]).startsWith('/api/v1/interaction/articles/9/comments?'))).toBe(true)
    const panel = wrapper.get('[data-testid="comment-panel"]')
    expect(panel.text()).toContain('紫悦读者')
    expect(panel.text()).toContain('这一章的收尾很有力量！')

    // Collapse comments -> unmounts CommentPanel and clears aria-controls
    await toggle.trigger('click')
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBeUndefined()
    expect(wrapper.find('[data-testid="literature-chapter-comments-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-panel"]').exists()).toBe(false)

    // Re-expand -> reuses already-loaded comments without refetching and restores aria-controls
    await toggle.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('aria-controls')).toBe('literature-chapter-comments-panel')
    expect(commentFetchCount).toBe(1)
    expect(wrapper.get('[data-testid="comment-panel"]').text()).toContain('这一章的收尾很有力量！')
    wrapper.unmount()
  })

  it('preserves reading scroll position and saved reading progress when expanding and collapsing comments', async () => {
    vi.useFakeTimers()
    try {
      const ScrolledHost = defineComponent({
        components: { ChapterPage },
        template: '<div data-testid="app-content"><Suspense><ChapterPage /></Suspense></div>'
      })

      window.localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify({
        9: { chapterId: '12', scrollRatio: 0.5, updatedAt: 5000 }
      }))
      const fetch = vi.fn(async (url: string) => {
        if (url === '/api/v1/content/articles/9') return { data: article() }
        if (url === '/api/v1/content/articles/9/chapters/12') return { data: chapter() }
        if (url.startsWith('/api/v1/interaction/articles/9/comments?')) {
          return { data: { items: [], nextCursor: null, hasMore: false } }
        }
        throw new Error(`unexpected request ${url}`)
      })
      ;(globalThis as Record<string, unknown>).$fetch = fetch

      const wrapper = mount(ScrolledHost, { global })
      const scroller = wrapper.get('[data-testid="app-content"]').element as HTMLElement
      let currentScrollHeight = 1800
      Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => currentScrollHeight })
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 800 })
      await flushPromises()

      expect(scroller.scrollTop).toBe(500)
      scroller.scrollTop = 750
      scroller.dispatchEvent(new Event('scroll'))
      vi.advanceTimersToNextFrame()
      vi.advanceTimersByTime(READING_PROGRESS_LOCAL_DEBOUNCE_MS)
      expect(JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')['9']?.scrollRatio).toBe(0.75)

      const toggle = wrapper.get('[data-testid="literature-chapter-comments-toggle"]')
      currentScrollHeight = 2600
      await toggle.trigger('click')
      await flushPromises()

      expect(scroller.scrollTop).toBe(750)
      expect(JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')['9']).toMatchObject({
        chapterId: '12',
        scrollRatio: 0.75
      })

      currentScrollHeight = 1800
      await toggle.trigger('click')
      await flushPromises()

      expect(scroller.scrollTop).toBe(750)
      expect(JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')['9']).toMatchObject({
        chapterId: '12',
        scrollRatio: 0.75
      })
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows a compact retry state when loading chapter comments fails and recovers on retry', async () => {
    let attempt = 0
    const fetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/content/articles/9') return { data: article() }
      if (url === '/api/v1/content/articles/9/chapters/12') return { data: chapter() }
      if (url.startsWith('/api/v1/interaction/articles/9/comments?')) {
        attempt += 1
        if (attempt === 1) throw httpFailure(500, 'api.internal_error')
        return { data: { items: [], nextCursor: null, hasMore: false } }
      }
      throw new Error(`unexpected request ${url}`)
    })
    ;(globalThis as Record<string, unknown>).$fetch = fetch

    const wrapper = await mountPage()
    await wrapper.get('[data-testid="literature-chapter-comments-toggle"]').trigger('click')
    await flushPromises()

    const retryBtn = wrapper.get('[data-testid="literature-chapter-comments-retry"]')
    expect(wrapper.find('[data-testid="comment-panel"]').exists()).toBe(false)

    await retryBtn.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(attempt).toBe(2)
    expect(wrapper.find('[data-testid="comment-panel"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('lazy-loads CommentPanel via defineAsyncComponent behind the commentsOpen v-if guard', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/pages/literature/[id]/chapters/[chapterId].vue'),
      'utf8'
    )
    expect(source).not.toMatch(/^\s*import\s+[^\n]*CommentPanel\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../../../components/content/detail/CommentPanel.vue\'))')
    expect(source).toMatch(/<div\b[^>]*\bv-if="commentsOpen"[^>]*\bid="literature-chapter-comments-panel"/s)
  })
})
