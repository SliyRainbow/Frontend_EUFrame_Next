/**
 * 推荐设置的内页「不想看的内容」：屏蔽的标签、创作者，标过不感兴趣的作品。
 *
 * 钉住：三块在挂载后各自取回；恢复一项就从列表里拿掉；全部恢复作品告诉他恢复了几部；返回的是推荐设置。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import NotInterestedPage from '../../app/pages/account/recommendation/not-interested.vue'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})

const notInterestedApi = vi.hoisted(() => ({
  fetchDismissedArticles: vi.fn(),
  fetchMutedAuthors: vi.fn(),
  fetchMutedTags: vi.fn(),
  restoreAllDismissedArticles: vi.fn(),
  undoNotInterested: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/notInterested', () => notInterestedApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const DISMISSED = {
  items: [{
    dismissedAt: '2026-09-25T01:00:00Z',
    content: {
      id: '42', authorId: '7', title: '一部作品', coverUrl: null, summary: null, type: 'VIDEO',
      viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
      createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
    }
  }],
  page: 1,
  totalPages: 1,
  totalElements: 1
}

describe('AccountNotInterestedPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(notInterestedApi), ...Object.values(feedback)]) mock.mockReset()
    notInterestedApi.fetchMutedTags.mockResolvedValue([{ id: '50', name: '冷门', mutedAt: '2026-09-25T01:00:00Z' }])
    notInterestedApi.fetchMutedAuthors.mockResolvedValue([])
    notInterestedApi.fetchDismissedArticles.mockResolvedValue(DISMISSED)
    notInterestedApi.undoNotInterested.mockResolvedValue(undefined)
  })

  it('loads the three lists and goes back to the recommendation settings', async () => {
    const wrapper = mount(NotInterestedPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="not-interested-tag-50"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="not-interested-article-42"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-subpage-back"]').attributes('href')).toBe('/account/recommendation')
  })

  it('takes a restored tag off the list', async () => {
    const wrapper = mount(NotInterestedPage, { global })
    await flushPromises()

    wrapper.get('[data-testid="not-interested-tag-50"]').element.dispatchEvent(new Event('remove', { cancelable: true }))
    await flushPromises()

    expect(notInterestedApi.undoNotInterested).toHaveBeenCalledWith({ kind: 'tag', id: '50', name: '冷门' }, expect.anything())
    expect(wrapper.find('[data-testid="not-interested-tag-50"]').exists()).toBe(false)
  })

  it('tells how many works came back after restoring them all', async () => {
    notInterestedApi.restoreAllDismissedArticles.mockResolvedValue(1)
    const wrapper = mount(NotInterestedPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="not-interested-articles-restore-all"]').trigger('click')
    await flushPromises()

    expect(feedback.success).toHaveBeenCalledWith({ title: '已恢复 1 部作品' })
    expect(wrapper.find('[data-testid="not-interested-article-42"]').exists()).toBe(false)
  })

  it('shows independent LoadErrorState blocks for failed sections and recovers on retry', async () => {
    notInterestedApi.fetchMutedTags
      .mockRejectedValueOnce(new Error('tags failed'))
      .mockResolvedValueOnce([{ id: '50', name: '冷门', mutedAt: '2026-09-25T01:00:00Z' }])
    notInterestedApi.fetchMutedAuthors
      .mockRejectedValueOnce(new Error('authors failed'))
      .mockResolvedValueOnce([{ id: '9', nickname: '作者甲', avatarUrl: null, mutedAt: '2026-09-25T01:00:00Z' }])
    notInterestedApi.fetchDismissedArticles
      .mockRejectedValueOnce(new Error('articles failed'))
      .mockResolvedValueOnce(DISMISSED)

    const wrapper = mount(NotInterestedPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="not-interested-tags-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="not-interested-authors-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="not-interested-articles-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="not-interested-tags-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="not-interested-tags-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="not-interested-tag-50"]').exists()).toBe(true)

    await wrapper.get('[data-testid="not-interested-authors-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="not-interested-authors-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="not-interested-author-9"]').exists()).toBe(true)

    await wrapper.get('[data-testid="not-interested-articles-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="not-interested-articles-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="not-interested-article-42"]').exists()).toBe(true)
  })

  it('keeps loaded articles visible when loading the next page fails and retries that page', async () => {
    const page1 = { ...DISMISSED, page: 1, totalPages: 2, totalElements: 2 }
    const page2 = {
      ...DISMISSED,
      items: [{
        dismissedAt: '2026-09-25T02:00:00Z',
        content: { ...DISMISSED.items[0]!.content, id: '43', title: '第二页作品' }
      }],
      page: 2,
      totalPages: 2,
      totalElements: 2
    }
    notInterestedApi.fetchDismissedArticles
      .mockResolvedValueOnce(page1)
      .mockRejectedValueOnce(new Error('page 2 failed'))
      .mockResolvedValueOnce(page2)

    const wrapper = mount(NotInterestedPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="not-interested-articles-next"]').trigger('click')
    await flushPromises()

    // Page 1 item remains visible alongside the compact retry banner
    expect(wrapper.find('[data-testid="not-interested-article-42"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="not-interested-articles-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="not-interested-articles-retry"]').trigger('click')
    await flushPromises()

    expect(notInterestedApi.fetchDismissedArticles).toHaveBeenLastCalledWith({ page: 2, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="not-interested-articles-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="not-interested-article-43"]').exists()).toBe(true)
  })
})
