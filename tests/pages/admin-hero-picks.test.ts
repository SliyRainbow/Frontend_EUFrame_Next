import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import HeroPicksPage from '../../app/pages/admin/content/picks.vue'
import { ApiError } from '../../app/services/http'
import type { ChannelHeroPicksData } from '../../app/features/content/api/channelHeroPicks'
import type { AdminContentItem } from '../../app/features/content/model/review'

const picksApi = vi.hoisted(() => ({
  HERO_PICK_CHANNELS: ['VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME'] as const,
  MAX_CHANNEL_HERO_PICKS: 12,
  MAX_HERO_RECOMMENDATION_LENGTH: 300,
  fetchChannelHeroPicks: vi.fn(),
  saveChannelHeroPicks: vi.fn()
}))
vi.mock('../../app/features/content/api/channelHeroPicks', () => picksApi)

const reviewApi = vi.hoisted(() => ({
  fetchAdminContentList: vi.fn()
}))
vi.mock('../../app/features/content/api/review', () => reviewApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const invalidateFeeds = vi.hoisted(() => vi.fn())
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeedInvalidation: () => invalidateFeeds
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    sessionKey: ref('editor:42'),
    isBackoffice: ref(true)
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UnsavedChangesGuard: { template: '<div />' },
    Teleport: true
  }
}

function candidate(id: string, title: string, summary = '作者原本填写的作品简介'): AdminContentItem {
  return {
    id,
    type: 'GAME',
    status: 'PUBLISHED',
    title,
    summary,
    coverUrl: null,
    authorId: '7',
    authorUsername: 'creator',
    authorNickname: '创作者',
    viewCount: 120,
    likeCount: 18,
    createdAt: '2026-11-10T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    rejectionReason: null,
    revisionStatus: null
  }
}

function channelData(overrides: Partial<ChannelHeroPicksData> = {}): ChannelHeroPicksData {
  return {
    type: 'GAME',
    heroSlotCount: 6,
    version: 2,
    items: [],
    ...overrides
  }
}

describe('admin channel hero picks page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    picksApi.fetchChannelHeroPicks.mockReset()
    picksApi.saveChannelHeroPicks.mockReset()
    reviewApi.fetchAdminContentList.mockReset()
    invalidateFeeds.mockReset()
    Object.values(feedback).forEach(fn => fn.mockReset())
  })

  it('lets editors pick published works, reorder them, write independent recommendations, and save', async () => {
    setMockRoute({ query: { type: 'game' } })
    const largeId = '9007199254740993'
    picksApi.fetchChannelHeroPicks.mockResolvedValueOnce(channelData())
    reviewApi.fetchAdminContentList.mockResolvedValueOnce({
      content: [candidate('101', '第一部作品'), candidate(largeId, '第二部精选佳作')],
      totalElements: 2,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true
    })
    picksApi.saveChannelHeroPicks.mockImplementation(async (_type, payload) => channelData({
      version: 3,
      items: [
        {
          position: 1,
          articleId: payload.items[0].articleId,
          title: '第二部精选佳作',
          summary: '作者原本填写的作品简介',
          coverUrl: null,
          authorId: '7',
          authorUsername: 'creator',
          authorNickname: '创作者',
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          rating: 'GENERAL',
          available: true,
          recommendation: payload.items[0].recommendation
        },
        {
          position: 2,
          articleId: payload.items[1].articleId,
          title: '第一部作品',
          summary: '作者原本填写的作品简介',
          coverUrl: null,
          authorId: '7',
          authorUsername: 'creator',
          authorNickname: '创作者',
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          rating: 'GENERAL',
          available: true,
          recommendation: payload.items[1].recommendation
        }
      ]
    }))

    const wrapper = mount(HeroPicksPage, { global })
    await flushPromises()

    expect(picksApi.fetchChannelHeroPicks).toHaveBeenCalledWith('GAME', expect.any(Object))
    expect(wrapper.find('[data-testid="hero-picks-empty"]').exists()).toBe(true)

    await wrapper.get('[data-testid="hero-picks-open-picker"]').trigger('click')
    await flushPromises()
    expect(reviewApi.fetchAdminContentList).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'GAME', status: 'PUBLISHED' }),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="hero-picks-select-101"]').trigger('click')
    // 已选入状态本身是一个可点击按钮，支持在弹窗内直接取消选择并重新选入
    expect(wrapper.find('[data-testid="hero-picks-picked-badge-101"]').exists()).toBe(true)
    await wrapper.get('[data-testid="hero-picks-picked-badge-101"]').trigger('click')
    expect(wrapper.find('[data-testid="hero-picks-picked-badge-101"]').exists()).toBe(false)
    await wrapper.get('[data-testid="hero-picks-select-101"]').trigger('click')
    await wrapper.get(`[data-testid="hero-picks-select-${largeId}"]`).trigger('click')

    await wrapper.get(`[data-testid="hero-pick-up-${largeId}"]`).trigger('click')
    const recField = wrapper.get(`[data-testid="hero-pick-recommendation-${largeId}"]`)
    ;(recField.element as HTMLInputElement).value = '编辑首推：叙事细腻的冒险佳作'
    await recField.trigger('input')

    expect(wrapper.get(`[data-testid="hero-pick-author-summary-${largeId}"]`).text()).toContain('作者原本填写的作品简介')

    await wrapper.get('[data-testid="hero-picks-save"]').trigger('click')
    await flushPromises()

    expect(picksApi.saveChannelHeroPicks).toHaveBeenCalledWith(
      'GAME',
      {
        version: 2,
        items: [
          { articleId: largeId, recommendation: '编辑首推：叙事细腻的冒险佳作' },
          { articleId: '101', recommendation: '' }
        ]
      },
      expect.any(Object)
    )
    expect(invalidateFeeds).toHaveBeenCalledTimes(1)
    expect(feedback.success).toHaveBeenCalledWith('分区精选配置已保存')
  })

  it('preserves local draft on 409 conflict and reloads latest revision when requested', async () => {
    setMockRoute({ query: { type: 'game' } })
    picksApi.fetchChannelHeroPicks
      .mockResolvedValueOnce(channelData({
        version: 1,
        items: [{
          position: 1,
          articleId: '201',
          title: '已有推荐作品',
          summary: '原始作者简介',
          coverUrl: null,
          authorId: '7',
          authorUsername: 'creator',
          authorNickname: '创作者',
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          rating: 'GENERAL',
          available: true,
          recommendation: '旧推荐语'
        }]
      }))
      .mockResolvedValueOnce(channelData({
        version: 2,
        items: [{
          position: 1,
          articleId: '201',
          title: '已有推荐作品',
          summary: '原始作者简介',
          coverUrl: null,
          authorId: '7',
          authorUsername: 'creator',
          authorNickname: '创作者',
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          rating: 'GENERAL',
          available: false,
          recommendation: '另一位编辑更新的推荐语'
        }]
      }))
    picksApi.saveChannelHeroPicks.mockRejectedValueOnce(new ApiError(409, '当前分区的精选配置已被其他编辑更新'))

    const wrapper = mount(HeroPicksPage, { global })
    await flushPromises()

    const recField = wrapper.get('[data-testid="hero-pick-recommendation-201"]')
    ;(recField.element as HTMLInputElement).value = '本地草稿推荐语'
    await recField.trigger('input')

    await wrapper.get('[data-testid="hero-picks-save"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="hero-picks-conflict-banner"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="hero-pick-recommendation-201"]').element as HTMLInputElement).value)
      .toBe('本地草稿推荐语')

    await wrapper.get('[data-testid="hero-picks-conflict-reload"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="hero-picks-conflict-banner"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="hero-pick-unavailable-201"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="hero-pick-recommendation-201"]').element as HTMLInputElement).value)
      .toBe('另一位编辑更新的推荐语')
  })
})
