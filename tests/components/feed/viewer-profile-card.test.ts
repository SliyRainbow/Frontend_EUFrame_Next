/**
 * 三栏版式左栏顶部的「我」。
 *
 * 钉住：等级与计数来自当前用户的完整资料（已取到就不再发请求）；完整资料到之前先用登录态里的
 * 昵称和头像，计数显示占位而不是假装是 0；资料属于别的账号时不用；没登录时整块不出现。
 */
import { mount } from '@vue/test-utils'
import ViewerProfileCard from '../../../app/components/feed/ViewerProfileCard.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useCurrentUserProfile } from '../../../app/composables/user/useCurrentUserProfile'

vi.mock('../../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { currentUser: ref<Record<string, unknown> | null>(null) }
  return { useAuthSession: () => session }
})

vi.mock('../../../app/composables/user/useCurrentUserProfile', async () => {
  const { ref } = await import('vue')
  const state = { profile: ref<Record<string, unknown> | null>(null), load: vi.fn(async () => null) }
  return { useCurrentUserProfile: () => state }
})

const session = useAuthSession() as unknown as { currentUser: { value: Record<string, unknown> | null } }
const current = useCurrentUserProfile() as unknown as {
  profile: { value: Record<string, unknown> | null }
  load: ReturnType<typeof vi.fn>
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const stat = (wrapper: ReturnType<typeof mount>, key: string) =>
  wrapper.get(`[data-testid="viewer-profile-${key}"] dd`).text()

describe('ViewerProfileCard', () => {
  beforeEach(() => {
    session.currentUser.value = { id: '42', nickname: '登录昵称', avatarUrl: '' }
    current.profile.value = null
    current.load.mockClear()
  })

  it('shows who is signed in with their level and counts, linked to their profile', () => {
    current.profile.value = {
      id: '42', nickname: '验收账号', avatar: 'javascript:alert(1)', level: 7,
      followingCount: 12, followerCount: 23456, contentCount: 3
    }
    const wrapper = mount(ViewerProfileCard, { global })

    expect(current.load).toHaveBeenCalledTimes(1)
    expect(wrapper.get('a').attributes('href')).toBe('/user/42')
    expect(wrapper.get('[data-testid="viewer-profile-name"]').text()).toBe('验收账号')
    expect(wrapper.get('[data-testid="level-badge"]').attributes('data-level')).toBe('7')
    expect([stat(wrapper, 'following'), stat(wrapper, 'followers'), stat(wrapper, 'works')]).toEqual(['12', '2.3万', '3'])
    // 不安全的头像地址不渲染成 img
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('stands in with the session user until the full profile arrives, without pretending the counts are zero', () => {
    session.currentUser.value = { id: '42', nickname: '登录昵称', avatarUrl: 'https://cdn.example/a.png' }
    const wrapper = mount(ViewerProfileCard, { global })

    expect(wrapper.get('[data-testid="viewer-profile-name"]').text()).toBe('登录昵称')
    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example/a.png')
    expect(wrapper.find('[data-testid="level-badge"]').exists()).toBe(false)
    expect(stat(wrapper, 'followers')).toBe('–')
  })

  it('ignores a profile that belongs to another account, and renders nothing when signed out', () => {
    current.profile.value = { id: '99', nickname: '别人', level: 9, followerCount: 5 }
    expect(mount(ViewerProfileCard, { global }).get('[data-testid="viewer-profile-name"]').text()).toBe('登录昵称')

    session.currentUser.value = null
    expect(mount(ViewerProfileCard, { global }).find('[data-testid="viewer-profile-card"]').exists()).toBe(false)
  })
})
