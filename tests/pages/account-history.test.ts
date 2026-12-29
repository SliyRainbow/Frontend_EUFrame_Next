/**
 * 账号中心「浏览历史」页。
 *
 * 钉住：读到之前是骨架屏而不是「还没有记录」；暂停记录时开关如实显示；清空走确认、服务端确认后才清、告诉他清了几条；
 * 删一条立刻从列表里消失；首屏失败就地给重试；这里只有记不记历史的开关，拨它走整份替换的接口。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import HistoryPage from '../../app/pages/account/history.vue'
import type { ViewHistoryEntry } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})

const historyApi = vi.hoisted(() => ({
  fetchViewHistory: vi.fn(),
  removeViewHistoryEntry: vi.fn(),
  clearViewHistory: vi.fn(),
  recordArticleView: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/viewHistory', () => historyApi)

const privacyApi = vi.hoisted(() => ({ fetchPrivacySetting: vi.fn(), updatePrivacySetting: vi.fn() }))
vi.mock('../../app/features/recommendation/api/privacySetting', () => privacyApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function entry(id: string, viewedAt = '2026-09-24T12:00:00Z'): ViewHistoryEntry {
  return {
    viewedAt,
    content: {
      id, authorId: '7', title: `作品 ${id}`, coverUrl: null, summary: null, type: 'VIDEO',
      viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
      createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
    }
  }
}

describe('AccountHistoryPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(historyApi), ...Object.values(privacyApi), ...Object.values(feedback)]) mock.mockReset()
    historyApi.fetchViewHistory.mockResolvedValue({ entries: [entry('1'), entry('2', '2026-09-24T11:00:00Z')], nextCursor: null, hasMore: false, hasStoredEntries: true })
    privacyApi.fetchPrivacySetting.mockResolvedValue({ historyEnabled: true, personalizedEnabled: true })
  })

  it('shows the skeleton until the first page arrives, then the entries', async () => {
    const wrapper = mount(HistoryPage, { global })
    expect(wrapper.find('[data-testid="account-history-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-history-empty"]').exists()).toBe(false)

    await flushPromises()

    expect(wrapper.find('[data-testid="view-history-entry-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="view-history-entry-2"]').exists()).toBe(true)
  })

  it('shows the paused switch as off, and has nothing to clear when empty', async () => {
    historyApi.fetchViewHistory.mockResolvedValue({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: false })
    privacyApi.fetchPrivacySetting.mockResolvedValue({ historyEnabled: false, personalizedEnabled: true })

    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="recommendation-privacy-historyEnabled"]').attributes('selected')).toBe('false')
    expect(wrapper.find('[data-testid="account-history-empty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-history-clear"]').attributes('disabled')).toBeDefined()
  })

  it('offers clearing when only filtered history remains', async () => {
    historyApi.fetchViewHistory.mockResolvedValue({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: true })
    historyApi.clearViewHistory.mockResolvedValue(1)
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="account-history-clear"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="account-history-clear"]').trigger('click')
    await wrapper.get('[data-testid="account-history-clear-confirm"]').trigger('click')
    await flushPromises()
    expect(historyApi.clearViewHistory).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-testid="account-history-clear"]').attributes('disabled')).toBeDefined()
  })

  it('clears only after confirming and tells how many records went', async () => {
    historyApi.clearViewHistory.mockResolvedValue(2)
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-history-clear"]').trigger('click')
    expect(historyApi.clearViewHistory).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="account-history-clear-confirm"]').trigger('click')
    await flushPromises()

    expect(historyApi.clearViewHistory).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="account-history-empty"]').exists()).toBe(true)
    expect(feedback.success).toHaveBeenCalledWith({ title: '已清空 2 条浏览记录' })
  })

  it('takes a removed entry off the list right away', async () => {
    historyApi.removeViewHistoryEntry.mockResolvedValue(undefined)
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="view-history-remove-1"]').trigger('click')

    expect(wrapper.find('[data-testid="view-history-entry-1"]').exists()).toBe(false)
    expect(historyApi.removeViewHistoryEntry).toHaveBeenCalledWith('1', expect.anything())
  })

  it('offers a retry when the first page fails', async () => {
    historyApi.fetchViewHistory
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ entries: [entry('1')], nextCursor: null, hasMore: false, hasStoredEntries: true })
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-history-error"]').exists()).toBe(true)
    await wrapper.get('[data-testid="account-history-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="view-history-entry-1"]').exists()).toBe(true)
  })

  it('pauses recording through the whole-setting update; personalization lives in the recommendation settings', async () => {
    privacyApi.updatePrivacySetting.mockImplementation(async setting => setting)
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="recommendation-privacy-personalizedEnabled"]').exists()).toBe(false)

    const control = wrapper.get('[data-testid="recommendation-privacy-historyEnabled"]')
    ;(control.element as HTMLElement & { selected: boolean }).selected = false
    await control.trigger('change')
    await flushPromises()

    expect(privacyApi.updatePrivacySetting).toHaveBeenCalledWith({ historyEnabled: false, personalizedEnabled: true }, expect.anything())
  })

  it('filters by media type chips and resets pagination back to page 1', async () => {
    historyApi.fetchViewHistory
      .mockResolvedValueOnce({ entries: [entry('1')], nextCursor: 'c2', hasMore: true, hasStoredEntries: true })
      .mockResolvedValueOnce({ entries: [entry('2')], nextCursor: null, hasMore: false, hasStoredEntries: true })
      .mockResolvedValueOnce({ entries: [entry('3')], nextCursor: null, hasMore: false, hasStoredEntries: true })
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-history-type-all"]').attributes('label')).toBe('全部')
    expect(wrapper.get('[data-testid="account-history-type-video"]').attributes('label')).toBe('视频')
    expect(wrapper.get('[data-testid="account-history-type-music"]').attributes('label')).toBe('音乐')
    expect(wrapper.get('[data-testid="account-history-type-literature"]').attributes('label')).toBe('文学')
    expect(wrapper.get('[data-testid="account-history-type-gallery"]').attributes('label')).toBe('图集')
    expect(wrapper.get('[data-testid="account-history-type-game"]').attributes('label')).toBe('游戏')

    await wrapper.get('[data-testid="account-history-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="view-history-entry-2"]').exists()).toBe(true)

    await wrapper.get('[data-testid="account-history-type-music"]').trigger('click')
    await flushPromises()

    expect(historyApi.fetchViewHistory).toHaveBeenNthCalledWith(3, { cursor: null, size: 20, type: 'MUSIC' }, expect.anything())
    expect(wrapper.find('[data-testid="view-history-entry-3"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-history-pagination"]').exists()).toBe(false)
  })

  it('debounces keyword search by 300ms, submits immediately on Enter, clears immediately, and caps at 100 chars', async () => {
    vi.useFakeTimers()
    try {
      historyApi.fetchViewHistory.mockResolvedValue({ entries: [entry('1')], nextCursor: null, hasMore: false, hasStoredEntries: true })
      const wrapper = mount(HistoryPage, { global })
      await flushPromises()
      expect(historyApi.fetchViewHistory).toHaveBeenCalledTimes(1)

      const search = wrapper.get('[data-testid="account-history-search"]')
      const inputEl = search.element as HTMLElement & { value: string }

      inputEl.value = '星'
      await search.trigger('input')
      vi.advanceTimersByTime(200)
      expect(historyApi.fetchViewHistory).toHaveBeenCalledTimes(1)

      inputEl.value = '星际'
      await search.trigger('input')
      vi.advanceTimersByTime(299)
      expect(historyApi.fetchViewHistory).toHaveBeenCalledTimes(1)

      vi.advanceTimersByTime(1)
      await flushPromises()
      expect(historyApi.fetchViewHistory).toHaveBeenNthCalledWith(2, { cursor: null, size: 20, keyword: '星际' }, expect.anything())

      // Immediate submit on Enter with >100 chars is capped to 100 chars and cancels debounce
      const longQuery = 'k'.repeat(120)
      inputEl.value = longQuery
      await search.trigger('input')
      await search.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(historyApi.fetchViewHistory).toHaveBeenNthCalledWith(3, { cursor: null, size: 20, keyword: 'k'.repeat(100) }, expect.anything())

      vi.advanceTimersByTime(400)
      await flushPromises()
      expect(historyApi.fetchViewHistory).toHaveBeenCalledTimes(3)

      // Clear button resets keyword immediately
      await wrapper.get('[data-testid="account-history-search-clear"]').trigger('click')
      await flushPromises()
      expect(historyApi.fetchViewHistory).toHaveBeenNthCalledWith(4, { cursor: null, size: 20 }, expect.anything())
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows filtered empty state with reset button and restores unfiltered list on click', async () => {
    historyApi.fetchViewHistory
      .mockResolvedValueOnce({ entries: [entry('1')], nextCursor: null, hasMore: false, hasStoredEntries: true })
      .mockResolvedValueOnce({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: true })
      .mockResolvedValueOnce({ entries: [entry('1')], nextCursor: null, hasMore: false, hasStoredEntries: true })
    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-history-type-game"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="account-history-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-history-empty"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="account-history-reset-filters"]').text()).toContain('重置筛选')
    // Clear-all remains enabled because stored history exists outside the active filter
    expect(wrapper.get('[data-testid="account-history-clear"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="account-history-reset-filters"]').trigger('click')
    await flushPromises()

    expect(historyApi.fetchViewHistory).toHaveBeenNthCalledWith(3, { cursor: null, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="view-history-entry-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-history-empty-filtered"]').exists()).toBe(false)
  })

  it('shows inline compact LoadErrorState for the history privacy toggle when loading privacy settings fails', async () => {
    privacyApi.fetchPrivacySetting
      .mockRejectedValueOnce(new Error('privacy down'))
      .mockResolvedValueOnce({ historyEnabled: true, personalizedEnabled: true })

    const wrapper = mount(HistoryPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="recommendation-privacy-historyEnabled-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="recommendation-privacy-historyEnabled"]').exists()).toBe(false)

    await wrapper.get('[data-testid="recommendation-privacy-historyEnabled-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="recommendation-privacy-historyEnabled-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="recommendation-privacy-historyEnabled"]').attributes('selected')).toBe('true')
  })
})
