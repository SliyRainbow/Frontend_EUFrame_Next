import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, useColorMode, useI18n } from '#imports'
import SharePosterDialog from '../../../app/components/shared/SharePosterDialog.vue'
import { useSharePoster } from '../../../app/composables/ui/useSharePoster'
import { normalizePosterExcerpt, wrapCanvasLines } from '../../../app/utils/sharePosterRenderer'

const renderMock = vi.hoisted(() => vi.fn())
vi.mock('../../../app/utils/sharePosterRenderer', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/utils/sharePosterRenderer')>()),
  renderSharePoster: renderMock
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    Teleport: true,
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function markVisible(elements: Element[]) {
  const rect = {
    x: 0,
    y: 0,
    width: 100,
    height: 32,
    top: 0,
    right: 100,
    bottom: 32,
    left: 0,
    toJSON: () => ({})
  } as DOMRect
  const rectList = Object.assign([rect], {
    item: (index: number) => (index === 0 ? rect : null)
  }) as unknown as DOMRectList

  for (const el of elements) {
    Object.defineProperty(el, 'getClientRects', {
      configurable: true,
      value: () => rectList
    })
  }
}

describe('Share poster utilities and dialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.clearAllMocks()
    renderMock.mockImplementation(async ({ theme }) => ({
      blob: new Blob([`poster-${theme}`], { type: 'image/png' }),
      dataUrl: `blob:https://nextdev.eqmemory.cn/poster-${theme}`,
      width: 1200,
      height: 1800
    }))
  })

  it('strips smiley shortcodes and normalizes whitespace in poster excerpts', () => {
    expect(normalizePosterExcerpt('  你好 [小马:ajdoubt]   世界 \n\n 第二段  ')).toBe('你好 世界 第二段')
    expect(normalizePosterExcerpt('这是一段较长的文字摘录用于验证截断逻辑', 10)).toBe('这是一段较长的文字摘…')
  })

  it('wraps mixed CJK and English words within pixel bounds and ellipsizes overflow', () => {
    const fakeCtx = {
      measureText: (text: string) => ({
        width: [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 127 ? 14 : 7), 0)
      }) as TextMetrics
    }
    const lines = wrapCanvasLines(
      fakeCtx,
      '欢迎来到 EQMemory 同人创作社区探索更多精彩视频与音乐作品',
      140,
      2
    )
    expect(lines).toHaveLength(2)
    expect(lines[1]?.endsWith('…')).toBe(true)
  })

  it('manages global share poster state and defaults url to window location', () => {
    const { posterState, openSharePoster, closeSharePoster } = useSharePoster()
    expect(posterState.value.open).toBe(false)

    openSharePoster({ kind: 'VIDEO', title: '小马剧场' })
    expect(posterState.value.open).toBe(true)
    expect(posterState.value.payload?.title).toBe('小马剧场')
    expect(posterState.value.payload?.url).toBeTruthy()

    closeSharePoster()
    expect(posterState.value.open).toBe(false)
    expect(posterState.value.payload).toBeNull()
  })

  it('follows active site color mode, closes on backdrop click, and uses icon-only action dock', async () => {
    const colorMode = useColorMode()
    colorMode.preference = 'light'
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const wrapper = mount(SharePosterDialog, {
      global,
      props: {
        open: true,
        payload: {
          kind: 'MUSIC',
          title: '星夜巡游',
          url: 'https://nextdev.eqmemory.cn/music/42',
          authorName: '溯光乐团',
          summary: '一段温柔的钢琴与弦乐合奏。'
        }
      }
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="share-poster-theme-light"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="share-poster-close"]').exists()).toBe(false)
    expect(renderMock).toHaveBeenCalledTimes(1)
    expect(renderMock.mock.calls[0]?.[0]).toMatchObject({ theme: 'light' })
    expect(wrapper.get('[data-testid="share-poster-image"]').attributes('src')).toContain('poster-light')

    // 切换全站主题时邮票配色自动跟随重绘
    colorMode.preference = 'dark'
    await flushPromises()
    expect(renderMock).toHaveBeenCalledTimes(2)
    expect(renderMock.mock.calls[1]?.[0]).toMatchObject({ theme: 'dark' })
    expect(wrapper.get('[data-testid="share-poster-image"]').attributes('src')).toContain('poster-dark')

    await wrapper.get('[data-testid="share-poster-copy-link"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('星夜巡游 https://nextdev.eqmemory.cn/music/42')
    expect(feedback.success).toHaveBeenCalled()

    await wrapper.get('[data-testid="share-poster-dialog"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)

    wrapper.unmount()
  })

  it('shows error feedback without calling document.execCommand when clipboard API is unavailable', async () => {
    const { t } = useI18n()
    const execCommand = vi.fn()
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined
    })

    const wrapper = mount(SharePosterDialog, {
      global,
      props: {
        open: true,
        payload: {
          kind: 'MUSIC',
          title: '社区指南',
          url: 'https://nextdev.eqmemory.cn/articles/7'
        }
      }
    })
    await flushPromises()

    await wrapper.get('[data-testid="share-poster-copy-link"]').trigger('click')
    await flushPromises()

    expect(execCommand).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(feedback.error).toHaveBeenCalledWith(t('sharePoster.copyLinkFailed'))

    wrapper.unmount()
  })

  it('shows error feedback when clipboard writeText rejects', async () => {
    const { t } = useI18n()
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const wrapper = mount(SharePosterDialog, {
      global,
      props: {
        open: true,
        payload: {
          kind: 'MUSIC',
          title: '社区指南',
          url: 'https://nextdev.eqmemory.cn/articles/7'
        }
      }
    })
    await flushPromises()

    await wrapper.get('[data-testid="share-poster-copy-link"]').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith('社区指南 https://nextdev.eqmemory.cn/articles/7')
    expect(feedback.success).not.toHaveBeenCalled()
    expect(feedback.error).toHaveBeenCalledWith(t('sharePoster.copyLinkFailed'))

    wrapper.unmount()
  })

  it('focuses the overlay, cycles Tab/Shift+Tab across enabled dock buttons, ignores IME Escape, revokes blob on close, and restores trigger focus', async () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const Host = defineComponent({
      setup() {
        const open = ref(false)
        return () => h('div', [
          h('button', { id: 'poster-trigger', onClick: () => { open.value = true } }, 'Share'),
          h(SharePosterDialog, {
            open: open.value,
            payload: {
              kind: 'MUSIC',
              title: '星夜巡游',
              url: 'https://nextdev.eqmemory.cn/music/42'
            },
            onClose: () => { open.value = false }
          })
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body, global })
    try {
      const trigger = document.getElementById('poster-trigger') as HTMLButtonElement
      trigger.focus()

      await wrapper.get('#poster-trigger').trigger('click')
      await flushPromises()
      await nextTick()

      const dialog = wrapper.get('[data-testid="share-poster-dialog"]').element as HTMLElement
      expect(document.activeElement).toBe(dialog)

      const copyLinkBtn = wrapper.get('[data-testid="share-poster-copy-link"]').element as HTMLButtonElement
      const downloadBtn = wrapper.get('[data-testid="share-poster-download"]').element as HTMLButtonElement
      markVisible([...dialog.querySelectorAll('*')])

      // Tab from overlay focuses the first enabled dock button.
      const tabFromOverlay = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabFromOverlay)
      expect(tabFromOverlay.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(copyLinkBtn)

      // Shift+Tab from first button wraps to the last enabled dock button.
      const shiftTabFromFirst = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
      dialog.dispatchEvent(shiftTabFromFirst)
      expect(shiftTabFromFirst.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(downloadBtn)

      // Tab from last button wraps back to the first enabled dock button.
      const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabFromLast)
      expect(tabFromLast.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(copyLinkBtn)

      // Escape during IME composition must be ignored.
      const composingEscape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })
      dialog.dispatchEvent(composingEscape)
      await nextTick()
      expect(composingEscape.defaultPrevented).toBe(false)
      expect(wrapper.find('[data-testid="share-poster-dialog"]').exists()).toBe(true)

      // Non-composing Escape closes the dialog, revokes the poster blob, and restores trigger focus.
      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      dialog.dispatchEvent(escapeEvent)
      await nextTick()
      await nextTick()

      expect(escapeEvent.defaultPrevented).toBe(true)
      expect(wrapper.find('[data-testid="share-poster-dialog"]').exists()).toBe(false)
      expect(revokeSpy).toHaveBeenCalledWith('blob:https://nextdev.eqmemory.cn/poster-light')
      expect(document.activeElement).toBe(trigger)
    } finally {
      revokeSpy.mockRestore()
      wrapper.unmount()
    }
  })
})
