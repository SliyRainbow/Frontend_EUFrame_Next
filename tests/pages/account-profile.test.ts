/**
 * 个人资料设置页测试。
 *
 * 覆盖：SSR 水合前原生输入值吸收保护、后台用户重验时不覆盖已编辑草稿，以及可选身份设定字段（enableProfileRace）显隐。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks, routeLeaveGuards } from '#imports'
import ProfilePage from '../../app/pages/account/profile.vue'
import type { UserProfileVO, UserUpdatePayload } from '../../app/features/user/api/profile'

function buildProfile(overrides: Partial<UserProfileVO> = {}): UserProfileVO {
  return {
    id: '13',
    username: 'acceptance_member_desktop',
    nickname: 'User_acceptance_member_desktop',
    avatar: '',
    banner: '',
    bio: '',
    ipLocation: null,
    role: 'USER',
    level: 1,
    experience: 0,
    points: 2000,
    balance: 100,
    gender: 'SECRET',
    race: '',
    location: '',
    birthday: '',
    qqId: '',
    qqBound: false,
    wxBound: false,
    createdAt: '2026-12-19T00:00:00Z',
    followed: false,
    followerCount: 0,
    followingCount: 0,
    contentCount: 0,
    videoCount: 0,
    musicCount: 0,
    galleryCount: 0,
    gameCount: 0,
    literatureCount: 0,
    postCount: 0,
    commentCount: 0,
    favoriteCount: 0,
    likeCount: 0,
    decorations: { avatarFrame: null, title: null },
    theme: null,
    ...overrides
  }
}

const profileRef = ref<UserProfileVO | null>(buildProfile())
const pendingRef = ref(false)
const updateSpy = vi.fn(async (payload: UserUpdatePayload): Promise<UserProfileVO> => {
  const next = buildProfile({
    ...(profileRef.value ?? {}),
    nickname: payload.nickname ?? profileRef.value?.nickname ?? '',
    bio: payload.bio ?? profileRef.value?.bio ?? ''
  })
  profileRef.value = next
  return next
})
const refreshSpy = vi.fn(async () => profileRef.value)

vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: profileRef,
    pending: pendingRef,
    update: updateSpy,
    refresh: refreshSpy
  })
}))

const settingsRef = ref({
  registration: {
    allowChangeUsername: false,
    usernameMinLength: 4,
    enableProfileRace: true
  }
})
vi.mock('../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ settings: settingsRef })
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true,
    UMdSelect: {
      props: ['modelValue', 'options'],
      emits: ['update:modelValue'],
      template: '<div data-testid="account-profile-gender" />'
    }
  }
}

describe('AccountProfilePage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileRef.value = buildProfile()
    pendingRef.value = false
    settingsRef.value = {
      registration: {
        allowChangeUsername: false,
        usernameMinLength: 4,
        enableProfileRace: true
      }
    }
    updateSpy.mockClear()
    refreshSpy.mockClear()
    feedback.success.mockClear()
    document.body.innerHTML = ''
  })

  it('adopts pre-hydration native input edits and preserves dirty fields across background profile refreshes', async () => {
    const ssrNickname = document.createElement('input')
    ssrNickname.id = 'acc-nickname'
    ssrNickname.setAttribute('value', 'User_acceptance_member_desktop')
    ssrNickname.value = '账号验收 desktop'
    document.body.appendChild(ssrNickname)

    const wrapper = mount(ProfilePage, { global })
    document.body.removeChild(ssrNickname)
    await flushPromises()

    expect((wrapper.get('#acc-nickname').element as HTMLInputElement).value).toBe('账号验收 desktop')

    // Simulate background profile revalidation arriving while the user edits bio
    profileRef.value = buildProfile({ points: 2005 })
    await flushPromises()
    expect((wrapper.get('#acc-nickname').element as HTMLInputElement).value).toBe('账号验收 desktop')

    await wrapper.get('#acc-bio').setValue('隔离数据的账号生命周期验收。')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(updateSpy).toHaveBeenCalledWith({
      nickname: '账号验收 desktop',
      bio: '隔离数据的账号生命周期验收。'
    })
    wrapper.unmount()
  })

  it('hides the optional profile race field when disabled in user policy settings', async () => {
    settingsRef.value.registration.enableProfileRace = false
    const wrapper = mount(ProfilePage, { global })
    await flushPromises()

    expect(wrapper.find('#acc-race').exists()).toBe(false)
    wrapper.unmount()
  })

  it('guards navigation with UnsavedChangesGuard when dirty and clears after saving', async () => {
    const wrapper = mount(ProfilePage, { global })
    await flushPromises()

    const leave = () => routeLeaveGuards.at(-1)?.()
    expect(leave()).toBe(true)

    await wrapper.get('#acc-bio').setValue('Updated bio draft')
    await nextTick()

    const decision = leave()
    expect(decision).toBeInstanceOf(Promise)
    await nextTick()
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(true)

    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(decision).resolves.toBe(false)

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(leave()).toBe(true)
    wrapper.unmount()
  })
})
