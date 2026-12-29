/**
 * 账号中心「推荐设置」页：只有一屏——个性化推荐的开关、推荐是怎么来的、两个内页入口。
 *
 * 钉住：挂载后才读开关；拨开关走整份替换的接口；说明一直在；兴趣标签、不想看的内容收在内页，
 * 这一页不去取它们的数据。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import RecommendationSettingsPage from '../../app/pages/account/recommendation/index.vue'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})

const privacyApi = vi.hoisted(() => ({ fetchPrivacySetting: vi.fn(), updatePrivacySetting: vi.fn() }))
vi.mock('../../app/features/recommendation/api/privacySetting', () => privacyApi)
const interestApi = vi.hoisted(() => ({ fetchInterests: vi.fn() }))
vi.mock('../../app/features/recommendation/api/interests', () => interestApi)
const notInterestedApi = vi.hoisted(() => ({ fetchMutedTags: vi.fn(), fetchMutedAuthors: vi.fn(), fetchDismissedArticles: vi.fn() }))
vi.mock('../../app/features/recommendation/api/notInterested', () => notInterestedApi)

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('AccountRecommendationSettingsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(privacyApi), ...Object.values(interestApi), ...Object.values(notInterestedApi)]) mock.mockReset()
    privacyApi.fetchPrivacySetting.mockResolvedValue({ historyEnabled: true, personalizedEnabled: true })
  })

  it('has only the personalization switch, the explanation and the entries to the inner pages', async () => {
    const wrapper = mount(RecommendationSettingsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled"]').attributes('selected')).toBe('true')
    // 记不记浏览历史在浏览历史页
    expect(wrapper.find('[data-testid="recommendation-privacy-historyEnabled"]').exists()).toBe(false)
    const explanation = wrapper.get('[data-testid="recommendation-explanation"]').text()
    expect(explanation).toContain('推荐是怎么来的')
    expect(explanation).toContain('内容分级')
    expect(wrapper.get('[data-testid="account-recommendation-entry-interests"]').attributes('href')).toBe('/account/recommendation/interests')
    expect(wrapper.get('[data-testid="account-recommendation-entry-not-interested"]').attributes('href')).toBe('/account/recommendation/not-interested')
    // 内页的数据留给内页取
    expect(interestApi.fetchInterests).not.toHaveBeenCalled()
    expect(notInterestedApi.fetchMutedTags).not.toHaveBeenCalled()
  })

  it('saves a flipped switch through the whole-setting update', async () => {
    privacyApi.updatePrivacySetting.mockImplementation(async setting => setting)
    const wrapper = mount(RecommendationSettingsPage, { global })
    await flushPromises()

    const control = wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled"]')
    ;(control.element as HTMLElement & { selected: boolean }).selected = false
    await control.trigger('change')
    await flushPromises()

    expect(privacyApi.updatePrivacySetting).toHaveBeenCalledWith({ historyEnabled: true, personalizedEnabled: false }, expect.anything())
  })

  it('shows inline compact LoadErrorState with pending guard when privacy setting fails to load and restores switch on retry', async () => {
    let resolveRetry!: (value: { historyEnabled: boolean; personalizedEnabled: boolean }) => void
    privacyApi.fetchPrivacySetting
      .mockRejectedValueOnce(new Error('privacy load failed'))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve }))

    const wrapper = mount(RecommendationSettingsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="recommendation-privacy-personalizedEnabled-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="recommendation-privacy-personalizedEnabled"]').exists()).toBe(false)

    await wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled-retry"]').attributes('disabled')).toBeDefined()

    resolveRetry({ historyEnabled: true, personalizedEnabled: false })
    await flushPromises()

    expect(wrapper.find('[data-testid="recommendation-privacy-personalizedEnabled-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled"]').attributes('selected')).toBe('false')
  })
})
