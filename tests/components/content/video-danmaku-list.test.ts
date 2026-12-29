import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import VideoDanmakuList from '../../../app/components/content/detail/VideoDanmakuList.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('VideoDanmakuList', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock
  })

  it('starts collapsed without fetching until expanded, then loads paginated danmaku and emits seek on click', async () => {
    fetchMock
      .mockResolvedValueOnce({
        data: {
          items: [
            { messageId: 'm1', episodeId: 'ep-1', userId: 'u1', text: '前方高能', time: 12.4, color: '#FFFFFF', mode: 0 },
            { messageId: 'm2', episodeId: 'ep-1', userId: 'u2', text: '神作打卡', time: 75.8, color: '#FF0000', mode: 1 }
          ],
          nextCursor: 'cursor-2',
          hasMore: true
        }
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            { messageId: 'm3', episodeId: 'ep-1', userId: 'u3', text: '片尾彩蛋', time: 3665, color: '#FFFFFF', mode: 2 }
          ],
          nextCursor: null,
          hasMore: false
        }
      })

    const wrapper = mount(VideoDanmakuList, {
      global,
      props: { episodeId: 'ep-1' }
    })

    expect(wrapper.find('[data-testid="danmaku-list-body"]').exists()).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="danmaku-list-toggle"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/content/videos/episodes/ep-1/danmaku',
      expect.objectContaining({
        query: expect.objectContaining({ limit: 100 })
      })
    )

    const initialRows = wrapper.findAll('[data-testid="danmaku-list-item"]')
    expect(initialRows).toHaveLength(2)
    expect(initialRows[0]!.text()).toContain('00:12')
    expect(initialRows[0]!.text()).toContain('前方高能')
    expect(initialRows[1]!.text()).toContain('01:15')

    await initialRows[1]!.trigger('click')
    expect(wrapper.emitted('seek')).toEqual([[75.8]])

    // Load second page via cursor
    await wrapper.get('[data-testid="danmaku-list-load-more"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/content/videos/episodes/ep-1/danmaku',
      expect.objectContaining({
        query: expect.objectContaining({ cursor: 'cursor-2' })
      })
    )

    const allRows = wrapper.findAll('[data-testid="danmaku-list-item"]')
    expect(allRows).toHaveLength(3)
    expect(allRows[2]!.text()).toContain('1:01:05')
    expect(allRows[2]!.text()).toContain('片尾彩蛋')
    expect(wrapper.find('[data-testid="danmaku-list-load-more"]').exists()).toBe(false)
  })

  it('reloads when episodeId changes while expanded and preserves loaded items if loadMore fails', async () => {
    fetchMock
      .mockResolvedValueOnce({
        data: {
          items: [{ messageId: 'm1', episodeId: 'ep-1', userId: 'u1', text: '第一集弹幕', time: 5, color: '#FFFFFF', mode: 0 }],
          nextCursor: 'c2',
          hasMore: true
        }
      })
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({
        data: {
          items: [{ messageId: 'm2', episodeId: 'ep-2', userId: 'u2', text: '第二集弹幕', time: 18, color: '#FFFFFF', mode: 0 }],
          nextCursor: null,
          hasMore: false
        }
      })

    const wrapper = mount(VideoDanmakuList, {
      global,
      props: { episodeId: 'ep-1' }
    })

    await wrapper.get('[data-testid="danmaku-list-toggle"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="danmaku-list-item"]')).toHaveLength(1)

    // Failing pagination keeps existing items and shows retry
    await wrapper.get('[data-testid="danmaku-list-load-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="danmaku-list-item"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="danmaku-list-load-more-error"]').exists()).toBe(true)

    // Switching episode resets and loads new episode's danmaku
    await wrapper.setProps({ episodeId: 'ep-2' })
    await flushPromises()
    const rows = wrapper.findAll('[data-testid="danmaku-list-item"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('第二集弹幕')
  })
})
