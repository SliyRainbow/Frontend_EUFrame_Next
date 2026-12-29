/**
 * 推荐设置的内页「兴趣标签」：你选的一组、根据浏览推断的一组，挑兴趣在弹窗里。
 *
 * 钉住：两组不重复（选过的只在「你选的」里），已经不在可选项里的旧兴趣照样列出；
 * 「你选的」× = 不再算选过，之后重取画像；推断的 × = 屏蔽，并告诉他去哪里恢复；
 * 关掉个性化时明说不再推断；弹窗保存整份选择、关上并重取画像。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import InterestsPage from '../../app/pages/account/recommendation/interests.vue'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})

const interestApi = vi.hoisted(() => ({
  fetchInterests: vi.fn(), saveInterests: vi.fn(), skipInterestOnboarding: vi.fn(), removeInterest: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/interests', () => interestApi)
const explanationApi = vi.hoisted(() => ({ fetchInterestProfile: vi.fn(), fetchNotInterestedOptions: vi.fn() }))
vi.mock('../../app/features/recommendation/api/explanation', () => explanationApi)
const notInterestedApi = vi.hoisted(() => ({ markNotInterested: vi.fn() }))
vi.mock('../../app/features/recommendation/api/notInterested', () => notInterestedApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// ModalDialog 的内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

const OVERVIEW = {
  options: [{ id: '20', name: '暮光闪闪', selected: true }, { id: '30', name: '搞笑', selected: false }],
  // 40 已经不在可选项里了
  declared: [{ id: '20', name: '暮光闪闪' }, { id: '40', name: '治愈' }],
  onboardingPending: false
}

const PROFILE = {
  personalized: true,
  tags: [
    { id: '3', name: '像素', weight: 1, declared: false, inferred: true },
    { id: '20', name: '暮光闪闪', weight: 0.6, declared: true, inferred: true }
  ]
}

function removeChip(wrapper: ReturnType<typeof mount>, testId: string) {
  wrapper.get(`[data-testid="${testId}"]`).element.dispatchEvent(new Event('remove', { cancelable: true }))
  return flushPromises()
}

describe('AccountInterestsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const api of [interestApi, explanationApi, notInterestedApi, feedback]) {
      for (const mock of Object.values(api)) mock.mockReset()
    }
    interestApi.fetchInterests.mockResolvedValue(OVERVIEW)
    interestApi.removeInterest.mockResolvedValue(undefined)
    explanationApi.fetchInterestProfile.mockResolvedValue(PROFILE)
    notInterestedApi.markNotInterested.mockResolvedValue(undefined)
  })

  it('lists the picks, including retired ones, and only the inferred interests that were not picked', async () => {
    const wrapper = mount(InterestsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-subpage-back"]').attributes('href')).toBe('/account/recommendation')
    expect(wrapper.find('[data-testid="declared-interest-20"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="declared-interest-40"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="inferred-interest-3"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="inferred-interest-20"]').exists()).toBe(false)
  })

  it('unpicks an interest and refreshes the profile, where it may come back as inferred', async () => {
    const wrapper = mount(InterestsPage, { global })
    await flushPromises()

    await removeChip(wrapper, 'declared-interest-40')

    expect(interestApi.removeInterest).toHaveBeenCalledWith('40', expect.anything())
    expect(wrapper.find('[data-testid="declared-interest-40"]').exists()).toBe(false)
    expect(explanationApi.fetchInterestProfile).toHaveBeenCalledTimes(2)
    expect(notInterestedApi.markNotInterested).not.toHaveBeenCalled()
  })

  it('mutes an inferred interest and says where to restore it', async () => {
    const wrapper = mount(InterestsPage, { global })
    await flushPromises()

    await removeChip(wrapper, 'inferred-interest-3')

    expect(notInterestedApi.markNotInterested).toHaveBeenCalledWith({ kind: 'tag', id: '3', name: '像素' }, expect.anything())
    expect(wrapper.find('[data-testid="inferred-interest-3"]').exists()).toBe(false)
    expect(feedback.success).toHaveBeenCalledWith({ title: '已去掉「像素」，可以在「不想看的内容」里恢复' })
    expect(interestApi.removeInterest).not.toHaveBeenCalled()
  })

  it('says no interests are inferred while personalization is off', async () => {
    explanationApi.fetchInterestProfile.mockResolvedValue({ personalized: false, tags: [] })
    const wrapper = mount(InterestsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-interests-off"]').exists()).toBe(true)
    // 选过的照样在：打开个性化后还用得上
    expect(wrapper.find('[data-testid="declared-interest-20"]').exists()).toBe(true)
  })

  it('saves the whole selection from the dialog, closes it and refreshes the profile', async () => {
    interestApi.saveInterests.mockResolvedValue({
      ...OVERVIEW,
      options: OVERVIEW.options.map(option => ({ ...option, selected: true })),
      declared: [...OVERVIEW.declared, { id: '30', name: '搞笑' }]
    })
    const wrapper = mount(InterestsPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="interest-selection-options"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-interests-choose"]').trigger('click')
    await wrapper.get('[data-testid="interest-option-30"]').trigger('click')
    // 挑的过程中不存
    expect(interestApi.saveInterests).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="interest-selection-save"]').trigger('click')
    await flushPromises()

    expect(interestApi.saveInterests).toHaveBeenCalledWith(['20', '40', '30'], expect.anything())
    expect(wrapper.find('[data-testid="interest-selection-options"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="declared-interest-30"]').exists()).toBe(true)
    expect(explanationApi.fetchInterestProfile).toHaveBeenCalledTimes(2)
  })

  it('shows independent compact LoadErrorState blocks for declared and inferred sections and retries only the failed section', async () => {
    let resolveDeclared!: (value: typeof OVERVIEW) => void
    interestApi.fetchInterests
      .mockRejectedValueOnce(new Error('declared failed'))
      .mockImplementationOnce(() => new Promise<typeof OVERVIEW>((resolve) => { resolveDeclared = resolve }))
    explanationApi.fetchInterestProfile
      .mockRejectedValueOnce(new Error('profile failed'))
      .mockResolvedValueOnce(PROFILE)

    const wrapper = mount(InterestsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-interests-declared-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-interests-inferred-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="account-interests-declared-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="account-interests-declared-retry"]').attributes('disabled')).toBeDefined()
    expect(interestApi.fetchInterests).toHaveBeenCalledTimes(2)
    expect(explanationApi.fetchInterestProfile).toHaveBeenCalledTimes(1)

    resolveDeclared(OVERVIEW)
    await flushPromises()
    expect(wrapper.find('[data-testid="account-interests-declared-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="declared-interest-20"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-interests-inferred-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="account-interests-inferred-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="account-interests-inferred-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="inferred-interest-3"]').exists()).toBe(true)
  })
})
