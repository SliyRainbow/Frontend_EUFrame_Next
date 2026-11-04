/**
 * 侧栏「我的关注」：名单兼作者筛选。
 *
 * 钉住：取当前账号关注列表第一页；「全部动态」与每个人都是可按下的筛选项，按下的发出选择；
 * 名单超出一页时可以接着加载、不重复；关注关系在别处变了（revision 加一）就从第一页重取；
 * 在途时换了账号，回来的名单属于上一个人，必须丢掉；取不到就整块不显示。
 */
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import FollowingAuthorList from '../../../app/components/feed/FollowingAuthorList.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { SpringPage } from '../../../app/services/http'
import type { UserProfileVO } from '../../../app/services/user/profile'

vi.mock('../../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { currentUser: ref<{ id: string } | null>({ id: '42' }) }
  return { useAuthSession: () => session }
})

const fetchFollowing = vi.fn()
vi.mock('../../../app/services/user/follow', () => ({
  fetchFollowing: (...args: unknown[]) => fetchFollowing(...args)
}))

enableAutoUnmount(afterEach)

const session = useAuthSession() as unknown as { currentUser: { value: { id: string } | null } }

const global = {
  stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } }
}

function person(id: string, avatar: string | null = null): UserProfileVO {
  return {
    id, nickname: `朋友 ${id}`, avatar, banner: null, bio: null, ipLocation: null,
    role: 'USER', createdAt: '2026-01-01T00:00:00Z', level: 1, experience: 0
  }
}

function page(people: UserProfileVO[], total = people.length): SpringPage<UserProfileVO> {
  return { content: people, totalElements: total, totalPages: 1, size: 20, number: 0, first: true, last: true, empty: !people.length }
}

async function settle() {
  await nextTick()
  await nextTick()
}

const rows = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('[data-testid="following-author"]').map(row => row.attributes('data-author-id'))

describe('FollowingAuthorList', () => {
  beforeEach(() => {
    fetchFollowing.mockReset()
    session.currentUser.value = { id: '42' }
  })

  it('lists whom the viewer follows under an «all updates» choice, with the total', async () => {
    fetchFollowing.mockResolvedValue(page([person('7'), person('8')], 2))
    const wrapper = mount(FollowingAuthorList, { global })
    expect(wrapper.find('[data-testid="following-authors-skeleton"]').exists()).toBe(true)
    await settle()

    expect(fetchFollowing).toHaveBeenCalledWith('42', { page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('[data-testid="following-author-all"]').text()).toBe('全部动态')
    expect(rows(wrapper)).toEqual(['7', '8'])
    expect(wrapper.text()).toContain('共 2 人')
  })

  it('marks the current choice and emits the person, or null for everyone', async () => {
    fetchFollowing.mockResolvedValue(page([person('7', 'https://cdn.example/a.png'), person('8')]))
    const wrapper = mount(FollowingAuthorList, { props: { selectedId: '8' }, global })
    await settle()

    expect(wrapper.get('[data-testid="following-author-all"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('[data-author-id="8"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-author-id="7"]').attributes('aria-label')).toBe('只看 朋友 7 的动态')

    await wrapper.get('[data-author-id="7"]').trigger('click')
    await wrapper.get('[data-testid="following-author-all"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([
      [{ id: '7', name: '朋友 7', avatar: 'https://cdn.example/a.png' }],
      [null]
    ])
  })

  it('loads the next page on demand without repeating anyone', async () => {
    fetchFollowing.mockResolvedValueOnce(page([person('7'), person('8')], 3))
    fetchFollowing.mockResolvedValueOnce(page([person('8'), person('9')], 3))
    const wrapper = mount(FollowingAuthorList, { global })
    await settle()

    await wrapper.get('[data-testid="following-authors-more"]').trigger('click')
    await settle()

    expect(fetchFollowing).toHaveBeenLastCalledWith('42', { page: 2, size: 20 }, expect.anything())
    expect(rows(wrapper)).toEqual(['7', '8', '9'])
    expect(wrapper.find('[data-testid="following-authors-more"]').exists()).toBe(false)
  })

  it('starts over from the first page when the follow relations changed elsewhere', async () => {
    fetchFollowing.mockResolvedValue(page([person('7')]))
    const wrapper = mount(FollowingAuthorList, { props: { revision: 0 }, global })
    await settle()

    fetchFollowing.mockResolvedValue(page([person('9'), person('7')]))
    await wrapper.setProps({ revision: 1 })
    await settle()

    expect(fetchFollowing).toHaveBeenLastCalledWith('42', { page: 1, size: 20 }, expect.anything())
    expect(rows(wrapper)).toEqual(['9', '7'])
  })

  it('does not reload when the session object is replaced by the same account', async () => {
    fetchFollowing.mockResolvedValue(page([person('7')]))
    mount(FollowingAuthorList, { global })
    await settle()

    session.currentUser.value = { id: '42' }
    await settle()

    expect(fetchFollowing).toHaveBeenCalledTimes(1)
  })

  it('drops a list that comes back after the account changed', async () => {
    let release!: (value: SpringPage<UserProfileVO>) => void
    fetchFollowing.mockReturnValueOnce(new Promise((resolve) => { release = resolve }))
    fetchFollowing.mockResolvedValueOnce(page([person('100')]))
    const wrapper = mount(FollowingAuthorList, { global })

    session.currentUser.value = { id: '43' }
    await settle()
    release(page([person('7')]))
    await settle()

    expect(rows(wrapper)).toEqual(['100'])
  })

  it('stays out of the way when the list cannot be loaded', async () => {
    fetchFollowing.mockRejectedValue(new Error('offline'))
    const wrapper = mount(FollowingAuthorList, { global })
    await settle()

    // 骨架不能一直挂着，也不冒出一个空壳
    expect(wrapper.find('[data-testid="following-authors"]').exists()).toBe(false)
  })
})
