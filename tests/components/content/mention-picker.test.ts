import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import MentionPicker from '../../../app/components/content/editor/MentionPicker.vue'
import type { SearchUser } from '../../../app/features/discovery/api/search'

const search = vi.hoisted(() => ({ fetchSearchResult: vi.fn() }))

vi.mock('../../../app/features/discovery/api/search', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../app/features/discovery/api/search')>(),
  fetchSearchResult: search.fetchSearchResult
}))

function user(id: string, nickname: string): SearchUser {
  return { id, nickname, username: null, avatar: null, bio: null, level: null }
}

/**
 * @ 选人面板挂在 body 上、贴着 @ 按钮定位：它的宿主（编辑器工具栏、评论框）常有 overflow 裁切。
 */
describe('MentionPicker', () => {
  let anchor: HTMLButtonElement

  beforeEach(() => {
    vi.useFakeTimers()
    search.fetchSearchResult.mockReset()
    anchor = document.createElement('button')
    document.body.append(anchor)
  })

  afterEach(() => {
    vi.useRealTimers()
    anchor.remove()
  })

  async function openPicker() {
    const wrapper = mount(MentionPicker, {
      attachTo: document.body,
      props: { open: false, anchor },
      global: { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
    })
    await wrapper.setProps({ open: true })
    await nextTick()
    return wrapper
  }

  function panel(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>('[data-testid="mention-picker"]')
  }

  function searchBox(): HTMLInputElement {
    return document.body.querySelector<HTMLInputElement>('[data-testid="mention-picker-search"]')!
  }

  async function type(value: string) {
    searchBox().value = value
    searchBox().dispatchEvent(new Event('input'))
    await nextTick()
  }

  async function press(key: string) {
    searchBox().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await nextTick()
  }

  it('renders outside the host, positioned against the @ button, with the search box focused', async () => {
    const wrapper = await openPicker()

    expect(panel()?.parentElement).toBe(document.body)
    expect(panel()?.style.position).toBe('fixed')
    expect(document.activeElement).toBe(searchBox())
    expect(panel()?.textContent).toContain('输入昵称或用户名查找')
    wrapper.unmount()
  })

  it('shows searching while the query settles, then lets the keyboard pick a result', async () => {
    search.fetchSearchResult.mockResolvedValue({ content: [user('1', '圣刃'), user('2', '圣光')] })
    const wrapper = await openPicker()

    await type('圣')
    expect(panel()?.textContent).toContain('搜索中')
    expect(panel()?.textContent).not.toContain('没有找到')

    await vi.advanceTimersByTimeAsync(250)
    expect(search.fetchSearchResult).toHaveBeenCalledWith(expect.objectContaining({ keyword: '圣', type: 'USER' }), expect.anything())
    const options = document.body.querySelectorAll('[data-testid="mention-picker-option"]')
    expect(options).toHaveLength(2)
    expect(searchBox().getAttribute('aria-activedescendant')).toBe(options[0]!.id)

    await press('ArrowDown')
    expect(searchBox().getAttribute('aria-activedescendant')).toBe(options[1]!.id)
    await press('Enter')
    expect(wrapper.emitted('select')).toEqual([[{ id: '2', label: '圣光' }]])
    wrapper.unmount()
  })

  it('ignores a slow answer for an older query', async () => {
    let answerFirst: (value: unknown) => void = () => undefined
    search.fetchSearchResult
      .mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve }))
      .mockResolvedValueOnce({ content: [user('3', '圣刃')] })
    const wrapper = await openPicker()

    await type('圣')
    await vi.advanceTimersByTimeAsync(250)
    await type('圣刃')
    answerFirst({ content: [user('9', '旧结果')] })
    await vi.advanceTimersByTimeAsync(0)
    expect(panel()?.textContent).not.toContain('旧结果')

    await vi.advanceTimersByTimeAsync(250)
    expect(panel()?.textContent).toContain('圣刃')
    wrapper.unmount()
  })

  it('closes on Escape and hands focus back to the @ button', async () => {
    const wrapper = await openPicker()

    await press('Escape')

    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(document.activeElement).toBe(anchor)
    wrapper.unmount()
  })

  it('closes on a press outside, but not on the @ button or inside the panel', async () => {
    const wrapper = await openPicker()

    anchor.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    searchBox().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(wrapper.emitted('close')).toBeUndefined()

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)

    await wrapper.setProps({ open: false })
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})
